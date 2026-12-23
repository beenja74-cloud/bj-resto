import { describe, expect, it, vi } from "vitest";

import { createPedidosStore, pedidosSelector } from "@/modules/pedidos/store";
import { motorScopeKey } from "@/modules/scope-guard";

const SCOPE_A = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  sucursalId: "22222222-2222-4222-8222-222222222222",
  actorId: "garzon-a",
};

describe("motor pedidos (dinero protegido)", () => {
  it("factory por scope arranca vacía: sin pedidos de otro scope", () => {
    const store = createPedidosStore({ tenantScope: motorScopeKey(SCOPE_A) });
    const s = store.getState();
    expect(s.orders).toEqual([]);
    expect(s.staff).toEqual([]);
    expect(s.tenantScope).toBe(motorScopeKey(SCOPE_A));
  });

  it("delega las acciones de líneas al slice sin reglas propias", async () => {
    const addLine = vi.fn(async () => {});
    const removeLine = vi.fn(async () => {});
    const setLinePriority = vi.fn(async () => {});
    const store = createPedidosStore({ addLine, removeLine, setLinePriority });
    const item = { id: "avocado" } as never;
    await store.getState().addLine("mesa-q2", item, [], null);
    expect(addLine).toHaveBeenCalledWith("mesa-q2", item, [], null);
    await store.getState().removeLine("mesa-q2", "linea-1", "cliente cambió");
    expect(removeLine).toHaveBeenCalledWith("mesa-q2", "linea-1", "cliente cambió");
    await store.getState().setLinePriority("mesa-q2", "linea-1", "urgente");
    expect(setLinePriority).toHaveBeenCalledWith("mesa-q2", "linea-1", "urgente");
  });

  it("no inventa líneas: una acción simulada no modifica el estado", async () => {
    const store = createPedidosStore();
    await store.getState().addLine("mesa-1", { id: "x" } as never, []);
    expect(store.getState().orders).toEqual([]);
  });

  it("pedidosSelector tipa selectores por campo", () => {
    const sel = pedidosSelector((s) => s.orders);
    const store = createPedidosStore({ orders: [{ id: "o1" } as never] });
    expect(sel(store.getState())).toEqual([{ id: "o1" }]);
  });
});
