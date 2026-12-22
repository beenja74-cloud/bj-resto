import { describe, expect, it, vi } from "vitest";

import { createInventarioStore, inventarioSelector } from "@/modules/inventario/store";
import { motorScopeKey } from "@/modules/scope-guard";

const SCOPE_A = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  sucursalId: "22222222-2222-4222-8222-222222222222",
  actorId: "encargado-a",
};

describe("motor inventario (Fase 2/5)", () => {
  it("factory por scope arranca vacía: sin insumos, movimientos ni recetas de otro scope", () => {
    const store = createInventarioStore({ tenantScope: motorScopeKey(SCOPE_A) });
    const s = store.getState();
    expect(s.inventory).toEqual([]);
    expect(s.movements).toEqual([]);
    expect(s.recipes).toEqual([]);
    expect(s.tenantScope).toBe(motorScopeKey(SCOPE_A));
  });

  it("frontera con carta: la superficie no expone menu ni proveedores/compras", () => {
    const store = createInventarioStore();
    const s = store.getState() as unknown as Record<string, unknown>;
    expect("menu" in s).toBe(false);
    expect("suppliers" in s).toBe(false);
    expect("purchases" in s).toBe(false);
  });

  it("delega adjustStock/setRecipe al slice sin duplicar reglas: args tal cual", async () => {
    const adjustStock = vi.fn(async () => {});
    const setRecipe = vi.fn(async () => {});
    const store = createInventarioStore({ adjustStock, setRecipe });
    await store.getState().adjustStock("insumo-1", -1);
    expect(adjustStock).toHaveBeenCalledWith("insumo-1", -1);
    await store.getState().setRecipe("plato-1", "insumo-1", 0.5);
    expect(setRecipe).toHaveBeenCalledWith("plato-1", "insumo-1", 0.5);
  });

  it("inventarioSelector tipa selectores por campo (inventory sin arrastrar todo el POS)", () => {
    const sel = inventarioSelector((s) => s.inventory);
    const store = createInventarioStore({ inventory: [{ id: "i1" } as never] });
    expect(sel(store.getState())).toEqual([{ id: "i1" }]);
  });
});
