import { describe, expect, it, vi } from "vitest";
import { createDomainBus } from "./bus";

const base = { tenantId: "t1", sucursalId: "s1" };
const entregada = (eventId?: string) => ({
  ...base,
  ...(eventId ? { eventId } : {}),
  type: "cocina.comanda_entregada" as const,
  payload: { ticketId: "k1", tableCode: "Q2", lines: [{ name: "Avocado Chicken", qty: 2 }] },
});

function makeBus() {
  const logger = { log: vi.fn() };
  let n = 0;
  const bus = createDomainBus({
    logger,
    clock: { now: () => Date.UTC(2026, 11, 23, 20, 0, 0) },
    ids: { newCommandId: () => `ev-${++n}`, newLocalId: () => `l-${n}` },
  });
  return { bus, logger };
}

describe("bus de eventos de dominio", () => {
  it("entrega al consumidor del tipo con envelope completo", async () => {
    const { bus } = makeBus();
    const got = vi.fn();
    bus.subscribe("cocina.comanda_entregada", got);
    const other = vi.fn();
    bus.subscribe("pedidos.linea_anulada", other);
    const r = await bus.publish(entregada());
    expect(r).toEqual({ accepted: true, duplicate: false, delivered: 1, failed: 0 });
    expect(other).not.toHaveBeenCalled();
    expect(got.mock.calls[0]![0]).toMatchObject({
      eventId: "ev-1",
      schemaVersion: 1,
      occurredAt: "2026-12-23T20:00:00.000Z",
      tenantId: "t1",
      sucursalId: "s1",
    });
  });

  it("descarta eventos inválidos sin llamar consumidores", async () => {
    const { bus, logger } = makeBus();
    const got = vi.fn();
    bus.subscribe("cocina.comanda_entregada", got);
    const r = await bus.publish({ ...entregada(), tenantId: "" });
    expect(r.accepted).toBe(false);
    expect(got).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith("warn", expect.any(String), expect.anything());
  });

  it("no entrega dos veces el mismo eventId", async () => {
    const { bus } = makeBus();
    const got = vi.fn();
    bus.subscribe("cocina.comanda_entregada", got);
    await bus.publish(entregada("same"));
    const r = await bus.publish(entregada("same"));
    expect(r.duplicate).toBe(true);
    expect(got).toHaveBeenCalledTimes(1);
  });

  it("un consumidor que falla no frena a los demás ni al productor", async () => {
    const { bus, logger } = makeBus();
    const after = vi.fn();
    bus.subscribe("cocina.comanda_entregada", () => {
      throw new Error("boom");
    });
    bus.subscribe("cocina.comanda_entregada", after);
    const r = await bus.publish(entregada());
    expect(r).toMatchObject({ delivered: 1, failed: 1 });
    expect(after).toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith("error", expect.any(String), expect.anything());
  });

  it("espera a los consumidores en orden y permite desuscribir", async () => {
    const { bus } = makeBus();
    const order: string[] = [];
    bus.subscribe("cocina.comanda_entregada", async () => {
      await new Promise((r) => setTimeout(r, 5));
      order.push("a");
    });
    const off = bus.subscribe("cocina.comanda_entregada", () => {
      order.push("b");
    });
    await bus.publish(entregada());
    expect(order).toEqual(["a", "b"]);
    off();
    await bus.publish(entregada());
    expect(order).toEqual(["a", "b", "a"]);
  });

  it("acota la ventana de duplicados", async () => {
    const logger = { log: vi.fn() };
    const bus = createDomainBus({ logger, dedupWindow: 1 });
    const got = vi.fn();
    bus.subscribe("cocina.comanda_entregada", got);
    await bus.publish(entregada("a"));
    await bus.publish(entregada("b"));
    await bus.publish(entregada("a"));
    expect(got).toHaveBeenCalledTimes(3);
  });
});

describe("contrato carta.disponibilidad_cambiada", () => {
  it("valida el payload sin montos", async () => {
    const { domainEventSchema } = await import("@/contracts/events");
    const base = {
      eventId: "e-1",
      schemaVersion: 1,
      occurredAt: new Date().toISOString(),
      tenantId: "t",
      sucursalId: "s",
      type: "carta.disponibilidad_cambiada",
    };
    expect(
      domainEventSchema.safeParse({
        ...base,
        payload: { itemId: "p1", name: "Latte", available: false },
      }).success,
    ).toBe(true);
    expect(
      domainEventSchema.safeParse({ ...base, payload: { itemId: "p1", available: false } }).success,
    ).toBe(false);
  });
});
