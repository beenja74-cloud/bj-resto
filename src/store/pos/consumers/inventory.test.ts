import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { from, scope } = vi.hoisted(() => ({
  from: vi.fn(),
  scope: { current: { tenantId: "t1", sucursalId: "s1", sucursalSlug: "demo" } },
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from, rpc: vi.fn() } }));
vi.mock("@/lib/tenant/pos-scope", () => ({ resolvePosScope: async () => scope.current }));
vi.mock("@/lib/kitchen-print", () => ({ printKitchenBatch: vi.fn() }));
vi.mock("@/lib/logs", () => ({ logMoney: vi.fn() }));
vi.mock("@/lib/pos-session", () => ({ getPosToken: () => "token", failPos: vi.fn() }));

import type { DomainEventOf } from "@/contracts/events";
import { createDomainBus } from "@/platform/events/bus";
import { createKitchenSlice } from "@/store/pos/slices/kitchen";
import { consumeDeliveredComanda, registerInventoryConsumers } from "./inventory";

type Row = Record<string, unknown>;
let inserts: Row[];
let updates: Row[];
let insertError: unknown;

function chain(result: unknown) {
  const c: Record<string, unknown> = {};
  for (const m of ["eq", "in", "or", "select", "update"]) c[m] = () => c;
  c["then"] = (r: (v: unknown) => unknown) => Promise.resolve(result).then(r);
  return c;
}

function mockSupabase() {
  from.mockImplementation((table: string) => ({
    insert: (row: Row) => {
      if (table === "inventory_movements") inserts.push(row);
      return Promise.resolve({ error: insertError });
    },
    update: (row: Row) => {
      if (table === "inventory_items") updates.push(row);
      return chain({ error: null });
    },
  }));
}

function makeState() {
  let state: Row = {
    actor: { name: "Ana", kind: "staff", id: "st1" },
    menu: [{ id: "avo", name: "Avocado Chicken" }],
    recipes: [{ itemId: "avo", inventoryItemId: "palta", qty: 0.5 }],
    inventory: [{ id: "palta", name: "Palta", stock: 10 }],
    movements: [],
    tickets: [],
  };
  const set = (patch: unknown) => {
    const next = typeof patch === "function" ? (patch as (s: Row) => Row)(state) : patch;
    state = { ...state, ...(next as Row) };
  };
  const get = (() => state) as never;
  return { set: set as never, get: get as never, patch: set, state: () => state };
}

const event = (
  over: Partial<{ tenantId: string; sucursalId: string }> = {},
): DomainEventOf<"cocina.comanda_entregada"> => ({
  eventId: "ev1",
  schemaVersion: 1,
  occurredAt: "2026-12-23T20:00:00.000Z",
  tenantId: "t1",
  sucursalId: "s1",
  ...over,
  type: "cocina.comanda_entregada",
  payload: {
    ticketId: "k1",
    tableCode: "Q2",
    lines: [{ name: "Avocado Chicken", qty: 2, itemId: "avo" }],
  },
});

beforeEach(() => {
  inserts = [];
  updates = [];
  insertError = null;
  scope.current = { tenantId: "t1", sucursalId: "s1", sucursalSlug: "demo" };
  from.mockReset();
  mockSupabase();
});

describe("consumidor de inventario para comanda entregada", () => {
  it("descuenta según receta y deja el movimiento con la comanda", async () => {
    const s = makeState();
    const n = await consumeDeliveredComanda(s.set, s.get, event());
    expect(n).toBe(1);
    expect(inserts[0]).toMatchObject({
      tenant_id: "t1",
      sucursal_id: "s1",
      inventory_item_id: "palta",
      delta: -1,
      stock_after: 9,
      ticket_id: "k1",
      reason: "consumo",
    });
    expect(updates).toEqual([{ stock: 9 }]);
    expect((s.state()["inventory"] as Row[])[0]!["stock"]).toBe(9);
  });

  it("no toca el stock si la comanda ya fue descontada (índice único)", async () => {
    insertError = { code: "23505" };
    const s = makeState();
    expect(await consumeDeliveredComanda(s.set, s.get, event())).toBe(0);
    expect(updates).toEqual([]);
  });

  it("no descuenta si el local cambió entre la entrega y el consumo (A→B)", async () => {
    scope.current = { tenantId: "t1", sucursalId: "s2", sucursalSlug: "otro" };
    const s = makeState();
    expect(await consumeDeliveredComanda(s.set, s.get, event())).toBe(0);
    expect(inserts).toEqual([]);
  });

  it("cocina publica y el consumidor registrado descuenta, sin acoplarse", async () => {
    const bus = createDomainBus({ logger: { log: vi.fn() } });
    const s = makeState();
    s.patch({
      tickets: [
        {
          id: "k1",
          tableCode: "Q2",
          station: "cocina",
          status: "listo",
          minutes: 0,
          priority: "normal",
          alertNote: null,
          createdAt: null,
          lines: [{ name: "Avocado Chicken", qty: 2, itemId: "avo" }],
        },
      ],
    });
    const off = registerInventoryConsumers(bus, s.set, s.get);
    const { domainBus } = await import("@/platform/events/bus");
    const spy = vi.spyOn(domainBus, "publish").mockImplementation((e) => bus.publish(e));
    from.mockImplementation((table: string) => ({
      insert: (row: Row) => {
        if (table === "inventory_movements") inserts.push(row);
        return Promise.resolve({ error: null });
      },
      update: (row: Row) => {
        if (table === "inventory_items") updates.push(row);
        return chain({ error: null });
      },
    }));
    const slice = createKitchenSlice(s.set, s.get, {} as never);
    await slice.setTicketStatus("k1", "entregado");
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ type: "cocina.comanda_entregada" }));
    expect(inserts).toHaveLength(1);
    expect(updates).toContainEqual({ stock: 9 });
    off();
    spy.mockRestore();
  });
});

describe("frontera cocina → inventario", () => {
  it("cocina ya no escribe stock ni lee recetas: sólo publica el evento", () => {
    const src = readFileSync("src/store/pos/slices/kitchen.ts", "utf8");
    expect(src).not.toMatch(/inventory_movements|inventory_items|buildConsumptionPlan|recipes/);
    expect(src).toMatch(/cocina\.comanda_entregada/);
  });
});
