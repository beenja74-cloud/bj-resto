import { describe, expect, it, vi } from "vitest";
import { createOfflineCoordinator } from "@/platform/offline/coordinator";

const CMD = "11111111-1111-4111-8111-111111111111";

function harness(
  overrides: {
    activeSlug?: string | null;
    execute?: (op: { commandId: string }) => Promise<unknown>;
    lease?: boolean;
  } = {},
) {
  const persisted: string[][] = [];
  const events: string[] = [];
  const coordinator = createOfflineCoordinator<string>({
    persist: async (ops) => {
      persisted.push(ops.map((o) => o.commandId));
      events.push("persist");
    },
    acquireLease: () => overrides.lease ?? true,
    releaseLease: () => {},
    execute: overrides.execute ?? (async () => undefined),
    activeSlug: () => overrides.activeSlug ?? "cafe-centro",
    isNetworkFailure: (e) => e instanceof Error && e.message === "NETWORK",
    now: () => 1000,
    random: () => 0.5,
  });
  coordinator.subscribe(() => events.push("emit"));
  return { coordinator, persisted, events };
}

describe("coordinador offline", () => {
  it("persiste ANTES de reflejar el comando como pendiente", async () => {
    const { coordinator, events } = harness();
    await coordinator.enqueue({
      commandId: CMD,
      kind: "insert",
      payload: "x",
      sucursalSlug: "cafe-centro",
    });
    expect(events[0]).toBe("persist");
    expect(coordinator.getState().ops).toHaveLength(1);
    expect(coordinator.getState().ops[0]?.motor).toBe("garzonaje");
  });

  it("no drena sin lease (otra pestaña está drenando)", async () => {
    const execute = vi.fn(async () => undefined);
    const { coordinator } = harness({ lease: false, execute });
    await coordinator.enqueue({
      commandId: CMD,
      kind: "rpc",
      payload: "x",
      sucursalSlug: "cafe-centro",
    });
    await coordinator.drain();
    expect(execute).not.toHaveBeenCalled();
  });

  it("bloquea (nunca reasigna) un comando de otra sucursal", async () => {
    const { coordinator } = harness({ activeSlug: "otra-sucursal" });
    await coordinator.enqueue({
      commandId: CMD,
      kind: "update",
      payload: "x",
      sucursalSlug: "cafe-centro",
    });
    await coordinator.drain();
    const op = coordinator.getState().ops[0];
    expect(op?.blocked).toBe(true);
    expect(op?.sucursalSlug).toBe("cafe-centro");
    expect(op?.lastError).toMatch(/scope/i);
  });

  it("rechazo de negocio bloquea para revisión; fallo de red reintenta con backoff", async () => {
    const biz = harness({
      execute: async () => {
        throw new Error("rechazado");
      },
    });
    await biz.coordinator.enqueue({
      commandId: CMD,
      kind: "checkout",
      payload: "x",
      sucursalSlug: "cafe-centro",
    });
    await biz.coordinator.drain();
    expect(biz.coordinator.getState().ops[0]?.blocked).toBe(true);

    const net = harness({
      execute: async () => {
        throw new Error("NETWORK");
      },
    });
    await net.coordinator.enqueue({
      commandId: CMD,
      kind: "checkout",
      payload: "x",
      sucursalSlug: "cafe-centro",
    });
    await net.coordinator.drain();
    const op = net.coordinator.getState().ops[0];
    expect(op?.blocked).toBe(false);
    expect(op?.nextTry).toBeGreaterThan(1000);
  });

  it("drena en orden y elimina sólo lo confirmado", async () => {
    const order: string[] = [];
    const { coordinator } = harness({
      execute: async (op) => {
        order.push(op.commandId);
      },
    });
    const B = "22222222-2222-4222-8222-222222222222";
    await coordinator.enqueue({
      commandId: CMD,
      kind: "insert",
      payload: "a",
      sucursalSlug: "cafe-centro",
    });
    await coordinator.enqueue({
      commandId: B,
      kind: "kitchen",
      payload: "b",
      sucursalSlug: "cafe-centro",
    });
    const res = await coordinator.drain();
    expect(res.sent).toBe(2);
    expect(order).toEqual([CMD, B]);
    expect(coordinator.getState().ops).toHaveLength(0);
  });

  it("si persistir falla tras un envío confirmado, cuenta sent y no duplica en memoria", async () => {
    let persistCalls = 0;
    const coordinator = createOfflineCoordinator<string>({
      persist: async () => {
        persistCalls += 1;
        // El primer persist (enqueue) OK; el de post-envío rechaza.
        if (persistCalls > 1) throw new Error("IndexedDB no disponible");
      },
      execute: async () => undefined,
      activeSlug: () => "cafe-centro",
      isNetworkFailure: () => false,
      now: () => 1000,
    });
    await coordinator.enqueue({
      commandId: CMD,
      kind: "rpc",
      payload: "x",
      sucursalSlug: "cafe-centro",
    });
    const res = await coordinator.drain();
    expect(res.sent).toBe(1);
    // El comando sigue en memoria para reintentar con la misma clave
    // idempotente tras reinicio; el servidor deduplicará por idempotencyKey.
    expect(coordinator.getState().ops).toHaveLength(1);
    expect(coordinator.getState().ops[0]?.commandId).toBe(CMD);
  });

  it("respuesta perdida tras commit: el reintento reutiliza la misma clave idempotente", async () => {
    const seenKeys: string[] = [];
    let attempts = 0;
    let clock = 1000;
    const coordinator = createOfflineCoordinator<string>({
      persist: async () => {},
      execute: async (op) => {
        attempts += 1;
        seenKeys.push(op.idempotencyKey ?? op.commandId);
        if (attempts === 1) throw new Error("NETWORK");
        return undefined;
      },
      activeSlug: () => "cafe-centro",
      isNetworkFailure: (e) => e instanceof Error && e.message === "NETWORK",
      now: () => clock,
      random: () => 0.5,
    });
    await coordinator.enqueue({
      commandId: CMD,
      kind: "checkout",
      payload: "x",
      sucursalSlug: "cafe-centro",
      idempotencyKey: "cobro-2026-001",
    });
    await coordinator.drain();
    // Forzar vencimiento del backoff para el segundo intento.
    const op = coordinator.getState().ops[0];
    expect(op?.blocked).toBe(false);
    clock = (op?.nextTry ?? 0) + 1;
    await coordinator.drain();
    expect(seenKeys).toEqual(["cobro-2026-001", "cobro-2026-001"]);
  });
});
