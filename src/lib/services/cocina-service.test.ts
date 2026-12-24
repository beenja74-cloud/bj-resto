import { describe, expect, it, vi } from "vitest";
import {
  applyLineDelivery,
  applyTicketStatus,
  createCocinaService,
  isMissingKitchenColumn,
} from "@/lib/services/cocina-service";
import type { KitchenTicket } from "@/lib/pos-data";
import type { TenantContext } from "@/lib/tenant/context";

const TENANT = "11111111-1111-4111-8111-111111111111";
const SUCURSAL = "22222222-2222-4222-8222-222222222222";

type Call = { table: string; op: string; payload?: unknown; filters: unknown[][] };

function makeDb(errors: Array<{ code?: string; message: string } | null> = []) {
  const calls: Call[] = [];
  const from = vi.fn((table: string) => {
    const make = (op: string, payload?: unknown) => {
      const call: Call = { table, op, payload, filters: [] };
      const result = { error: errors[calls.length] ?? null };
      calls.push(call);
      const q: Record<string, unknown> = {};
      for (const m of ["eq", "in", "or"]) {
        q[m] = (...args: unknown[]) => {
          call.filters.push([m, ...args]);
          return q;
        };
      }
      q["then"] = (r: (v: unknown) => unknown) => Promise.resolve(result).then(r);
      return q;
    };
    return {
      update: (p: unknown) => make("update", p),
      upsert: (p: unknown) => make("upsert", p),
      insert: (p: unknown) => make("insert", p),
    };
  });
  return { db: { from } as never, calls };
}

function makeCtx(db: unknown, scopeOk = true): TenantContext {
  return {
    slug: "x",
    nombre: "X",
    token: "t",
    deviceId: "d",
    deviceName: "D",
    db: db as TenantContext["db"],
    scope: scopeOk
      ? vi.fn().mockResolvedValue({ tenantId: TENANT, sucursalId: SUCURSAL, sucursalSlug: "x" })
      : vi.fn().mockRejectedValue(new Error("Sucursal no operativa")),
    key: (b) => b,
  };
}

const ticket: KitchenTicket = {
  id: "k1",
  tableCode: "Q2",
  station: "cocina",
  status: "listo",
  minutes: 3,
  createdAt: "2026-12-24T00:00:00.000Z",
  orderId: "o1",
  waiterName: null,
  priority: "normal",
  alertNote: null,
  lines: [
    { name: "Avocado Chicken", qty: 1 },
    { name: "Avocado Chicken", qty: 1 },
  ],
} as unknown as KitchenTicket;

const actor = { id: "st1", name: "Ana", kind: "staff" };
const AT = "2026-12-24T01:00:00.000Z";

describe("cocina: reglas de entrega (puras)", () => {
  it("entregar un plato de dos no cierra la comanda; el segundo sí", () => {
    const first = applyLineDelivery(ticket, 0, true, actor, AT);
    expect(first.todos).toBe(false);
    expect(first.status).toBe("listo");
    expect(first.row).toMatchObject({ delivered_at: null, delivered_by: null });

    const second = applyLineDelivery({ ...ticket, lines: first.lines }, 1, true, actor, AT);
    expect(second.todos).toBe(true);
    expect(second.status).toBe("entregado");
    expect(second.row).toMatchObject({
      status: "entregado",
      delivered_at: AT,
      delivered_by_name: "Ana",
      delivered_by: "st1",
    });
  });

  it("desmarcar un plato de una comanda entregada la devuelve a listo", () => {
    const all = applyTicketStatus(ticket, "entregado", actor, AT);
    const undo = applyLineDelivery(
      { ...ticket, status: "entregado", lines: all.lines },
      0,
      false,
      actor,
      null,
    );
    expect(undo.status).toBe("listo");
    expect(undo.lines[0]).toMatchObject({ deliveredAt: null, deliveredByName: null });
    expect(undo.lines[1]).toMatchObject({ deliveredAt: AT });
  });

  it("un actor que no es staff no queda como delivered_by", () => {
    const r = applyTicketStatus(ticket, "entregado", { name: "Caja", kind: "device" }, AT);
    expect(r.row).toMatchObject({ delivered_by_name: "Caja", delivered_by: null });
    expect(r.lines.every((l) => l.deliveredAt === AT)).toBe(true);
  });
});

describe("cocina: escrituras por el servicio", () => {
  it("enviarComandas fuerza el scope del servidor y usa upsert por batch_id", async () => {
    const { db, calls } = makeDb();
    const res = await createCocinaService(makeCtx(db)).enviarComandas([
      { batch_id: "b1", tenant_id: "otro", sucursal_id: "otra", priority: "alta" },
    ]);
    expect(res.error).toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.op).toBe("upsert");
    expect((calls[0]!.payload as Record<string, unknown>[])[0]).toMatchObject({
      tenant_id: TENANT,
      sucursal_id: SUCURSAL,
    });
  });

  it("sólo una base sin columnas nuevas cae al insert antiguo (sin priority/batch_id)", async () => {
    const { db, calls } = makeDb([
      { code: "PGRST204", message: "Could not find the 'batch_id' column" },
    ]);
    await createCocinaService(makeCtx(db)).enviarComandas([
      { batch_id: "b1", priority: "alta", station: "cocina" },
    ]);
    expect(calls.map((c) => c.op)).toEqual(["upsert", "insert"]);
    const legacy = (calls[1]!.payload as Record<string, unknown>[])[0]!;
    expect(legacy).not.toHaveProperty("batch_id");
    expect(legacy).not.toHaveProperty("priority");
    expect(legacy).toMatchObject({ station: "cocina", tenant_id: TENANT });
  });

  it("un permiso denegado no se disfraza de compatibilidad", async () => {
    const { db, calls } = makeDb([{ code: "42501", message: "permission denied" }]);
    const res = await createCocinaService(makeCtx(db)).enviarComandas([{ batch_id: "b1" }]);
    expect(res.error?.code).toBe("42501");
    expect(calls).toHaveLength(1);
    expect(isMissingKitchenColumn({ code: "42501", message: "x" })).toBe(false);
  });

  it("marcarEnviadas acepta id real o client_key y reintenta sin sent_at", async () => {
    const { db, calls } = makeDb([{ message: "column sent_at does not exist" }]);
    const uuid = "33333333-3333-4333-8333-333333333333";
    await createCocinaService(makeCtx(db)).marcarEnviadas([uuid, "local-1"], AT);
    expect(calls.map((c) => c.payload)).toEqual([{ sent: true, sent_at: AT }, { sent: true }]);
    for (const c of calls) {
      expect(c.filters).toContainEqual(["or", `id.in.(${uuid}),client_key.in.(${uuid},local-1)`]);
      expect(c.filters).toContainEqual(["eq", "tenant_id", TENANT]);
      expect(c.filters).toContainEqual(["eq", "sucursal_id", SUCURSAL]);
    }
  });

  it("guardarEntrega reintenta sin columnas de entrega; prioridad sin columnas no falla", async () => {
    const { db, calls } = makeDb([{ message: "column delivered_at does not exist" }]);
    const svc = createCocinaService(makeCtx(db));
    await svc.guardarEntrega("k1", {
      lines: [],
      status: "entregado",
      delivered_at: AT,
      delivered_by: "st1",
    });
    expect(calls[1]!.payload).toEqual({ lines: [], status: "entregado" });

    const p = makeDb([{ message: "column priority does not exist" }]);
    const res = await createCocinaService(makeCtx(p.db)).guardarPrioridad("k1", "alta", null);
    expect(res.error).toBeNull();
    expect(p.calls).toHaveLength(1);
  });

  it("sin scope operativo no escribe (fail-closed)", async () => {
    const { db, calls } = makeDb();
    await expect(createCocinaService(makeCtx(db, false)).guardarEntrega("k1", {})).rejects.toThrow(
      "Sucursal no operativa",
    );
    expect(calls).toHaveLength(0);
  });
});
