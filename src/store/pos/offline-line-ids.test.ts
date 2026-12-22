import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Ninguna llamada debe llegar a Supabase: el equipo está sin conexión.
const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, from } }));
vi.mock("@/lib/logs", () => ({ logMoney: vi.fn() }));
vi.mock("@/lib/pos-session", () => ({ getPosToken: () => "token", failPos: vi.fn() }));
vi.mock("@/lib/tenant/pos-scope", () => ({
  resolvePosScope: async () => ({ tenantId: "t1", sucursalId: "s1", sucursalSlug: "demo" }),
}));

import { discardOp, getOfflineState, newLocalId, reportNetwork } from "@/lib/offline-queue";
import type { Order } from "@/lib/pos-data";
import { createOrdersSlice } from "@/store/pos/slices/orders";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const item = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Avocado Chicken",
  price: 8000,
  available: true,
  station: "cocina",
};

function makeStore() {
  const order: Order = {
    id: "22222222-2222-4222-8222-222222222222",
    tableId: "mesa-q2",
    ticket: "#1",
    lines: [],
    waiterId: null,
    waiterName: null,
  };
  let state: Record<string, unknown> = {
    orders: [order],
    tables: [{ id: "mesa-q2", code: "Q2", status: "ocupada", guests: 2 }],
    operationalNotices: [],
    actor: null,
  };
  const set = (patch: unknown) => {
    const next = typeof patch === "function" ? patch(state) : patch;
    state = { ...state, ...(next as Record<string, unknown>) };
  };
  const get = () => ({ ...slice, ...state }) as never;
  const slice = createOrdersSlice(set as never, get as never, {} as never);
  return { slice, orders: () => state["orders"] as Order[] };
}

async function addAvocado(store: ReturnType<typeof makeStore>) {
  await store.slice.addLine("mesa-q2", item as never, [], null);
  const line = store.orders()[0]!.lines.at(-1)!;
  const alta = getOfflineState().ops.at(-1)!;
  expect(alta.kind).toBe("rpc");
  const args = (alta.payload as { fn: string; args: Record<string, unknown> }).args;
  expect((alta.payload as { fn: string }).fn).toBe("pos_order_line_create");
  return { line, clientKey: args["p_client_key"] };
}

describe("línea recién agregada sin conexión", () => {
  beforeEach(async () => {
    for (const op of getOfflineState().ops) await discardOp(op.id);
    rpc.mockReset();
    from.mockReset();
    reportNetwork(false);
  });

  it("anularla encola la anulación con el mismo id que se guarda en la base", async () => {
    const store = makeStore();
    const { line, clientKey } = await addAvocado(store);
    expect(line.id).toMatch(UUID);
    expect(clientKey).toBe(line.id);

    await store.slice.removeLine("mesa-q2", line.id, "Cliente cambió el pedido");

    const ops = getOfflineState().ops;
    expect(ops.map((o) => (o.payload as { fn?: string }).fn)).toEqual([
      "pos_order_line_create",
      "pos_remove_order_line",
    ]);
    const anulacion = (ops[1]!.payload as { args: Record<string, unknown> }).args;
    expect(anulacion["p_line_id"]).toBe(clientKey);
    expect(store.orders()[0]!.lines).toHaveLength(0);
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it("cambiar su prioridad se guarda en la cola, detrás del alta y con el mismo id", async () => {
    const store = makeStore();
    const { line, clientKey } = await addAvocado(store);

    await store.slice.setLinePriority("mesa-q2", line.id, "urgente" as never);

    const ops = getOfflineState().ops;
    expect(ops).toHaveLength(2);
    expect(ops[1]!.kind).toBe("update");
    expect(ops[1]!.payload).toMatchObject({
      table: "order_lines",
      patch: { priority: "urgente" },
      ids: [clientKey],
    });
    expect(store.orders()[0]!.lines[0]!.priority).toBe("urgente");
    expect(from).not.toHaveBeenCalled();
  });

  it("el id local siempre es un UUID, también sin crypto.randomUUID", () => {
    const original = crypto.randomUUID;
    try {
      Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
      expect(newLocalId()).toMatch(UUID);
    } finally {
      Object.defineProperty(crypto, "randomUUID", { value: original, configurable: true });
    }
    expect(newLocalId()).toMatch(UUID);
  });
});

describe("migración: la base guarda la línea con el id del equipo", () => {
  const sql = readFileSync(
    "supabase/migrations/20261222140000_order_line_id_from_client_key.sql",
    "utf8",
  );

  it("mantiene la firma y los permisos de pos_order_line_create", () => {
    expect(sql).toContain("create or replace function public.pos_order_line_create(");
    expect(sql).toContain(
      "grant execute on function public.pos_order_line_create(text, uuid, uuid, integer, jsonb, integer, text) to anon, authenticated, service_role;",
    );
    expect(sql).toContain("security definer");
  });

  it("usa p_client_key como id cuando es un UUID libre y si no genera uno", () => {
    expect(sql).toContain("v_line_id := p_client_key::uuid;");
    expect(sql).toContain("v_line_id := coalesce(v_line_id, gen_random_uuid());");
    expect(sql).toMatch(/insert into public\.order_lines\(id, order_id,/);
    expect(sql).toMatch(/values \(\s+v_line_id, v_order\.id,/);
  });

  it("sigue devolviendo la línea existente si el alta se reintenta", () => {
    const reintento = sql.indexOf("if found then return v_existing; end if;");
    const insert = sql.indexOf("insert into public.order_lines");
    expect(reintento).toBeGreaterThan(-1);
    expect(reintento).toBeLessThan(insert);
  });
});
