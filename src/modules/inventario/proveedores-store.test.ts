import { describe, expect, it, vi } from "vitest";

import {
  createProveedoresStore,
  proveedoresSelector,
  type ProveedoresDeps,
} from "@/modules/inventario/proveedores-store";

const SCOPE_A = { tenantId: "tenant-a", sucursalId: "sucursal-a" };
const SCOPE_B = { tenantId: "tenant-a", sucursalId: "sucursal-b" };

function ok(data: unknown) {
  return Promise.resolve({ data, error: null });
}

function makeDeps(over: Partial<ProveedoresDeps> = {}): ProveedoresDeps {
  return {
    resolveScope: vi.fn(async () => SCOPE_A),
    listSuppliers: vi.fn(() => ok([{ id: "p1", name: "Coca-Cola" }])),
    listPurchases: vi.fn(() => ok([{ id: "c1", status: "solicitada", total: 1000 }])),
    saveSupplier: vi.fn(() => ok({ id: "p2" })),
    deleteSupplier: vi.fn(() => ok(true)),
    createPurchase: vi.fn(() => ok("c2")),
    receivePurchase: vi.fn(() => ok("d1")),
    ...over,
  };
}

describe("motor inventario: proveedores/compras (Fase 5, Trabajo 1)", () => {
  it("load trae proveedores y compras del scope resuelto en servidor", async () => {
    const store = createProveedoresStore(makeDeps());
    await store.getState().load();
    const s = store.getState();
    expect(s.loaded).toBe(true);
    expect(s.suppliers.map((x) => x.id)).toEqual(["p1"]);
    expect(s.purchases.map((x) => x.id)).toEqual(["c1"]);
    expect(s.scopeKey).toContain("sucursal-a");
  });

  it("A -> B: una respuesta tardía de la sucursal A no repuebla el store de B", async () => {
    let releaseA: (v: { data: unknown; error: null }) => void = () => {};
    const slowA = new Promise<{ data: unknown; error: null }>((r) => (releaseA = r));
    const scopes = [SCOPE_A, SCOPE_B];
    const listSuppliers = vi
      .fn()
      .mockImplementationOnce(() => slowA)
      .mockImplementationOnce(() => ok([{ id: "pb", name: "Panadería B" }]));
    const store = createProveedoresStore(
      makeDeps({ resolveScope: vi.fn(async () => scopes.shift()!), listSuppliers }),
    );
    const loadA = store.getState().load();
    await Promise.resolve();
    await store.getState().load();
    releaseA({ data: [{ id: "pa", name: "Proveedor A" }], error: null });
    await loadA;
    expect(store.getState().suppliers.map((x) => x.id)).toEqual(["pb"]);
    expect(store.getState().scopeKey).toContain("sucursal-b");
  });

  it("reset (cambio de local) vacía datos y descarta cargas en curso", async () => {
    let release: (v: { data: unknown; error: null }) => void = () => {};
    const slow = new Promise<{ data: unknown; error: null }>((r) => (release = r));
    const store = createProveedoresStore(makeDeps({ listSuppliers: vi.fn(() => slow) }));
    const pending = store.getState().load();
    await Promise.resolve();
    store.getState().reset();
    release({ data: [{ id: "viejo", name: "Viejo" }], error: null });
    await pending;
    expect(store.getState().suppliers).toEqual([]);
    expect(store.getState().loaded).toBe(false);
  });

  it("sin scope válido falla cerrado y no lista nada", async () => {
    const deps = makeDeps({
      resolveScope: vi.fn(async () => {
        throw new Error("Sin sucursal");
      }),
    });
    const store = createProveedoresStore(deps);
    await expect(store.getState().load()).rejects.toThrow("Sin sucursal");
    expect(deps.listSuppliers).not.toHaveBeenCalled();
    expect(deps.listPurchases).not.toHaveBeenCalled();
  });

  it("acciones delegan tal cual y recargan; un error del servidor se propaga", async () => {
    const deps = makeDeps();
    const store = createProveedoresStore(deps);
    await store.getState().saveSupplier({ name: "Coca-Cola" });
    expect(deps.saveSupplier).toHaveBeenCalledWith({ name: "Coca-Cola" });
    await store.getState().receivePurchase("c1", { receivedBy: "inventario" });
    expect(deps.receivePurchase).toHaveBeenCalledWith("c1", { receivedBy: "inventario" });
    expect(deps.listSuppliers).toHaveBeenCalledTimes(2);

    const failing = createProveedoresStore(
      makeDeps({
        deleteSupplier: vi.fn(() =>
          Promise.resolve({ data: null, error: { message: "tiene compras registradas" } }),
        ),
      }),
    );
    await expect(failing.getState().removeSupplier("p1")).rejects.toThrow(
      "tiene compras registradas",
    );
  });

  it("si la escritura funcionó pero la recarga falla, no se informa como fallo de escritura", async () => {
    const store = createProveedoresStore(
      makeDeps({
        listPurchases: vi.fn(() => Promise.resolve({ data: null, error: { message: "red" } })),
      }),
    );
    await expect(store.getState().createPurchase({ supplierId: "p1", lines: [] })).resolves.toBe(
      undefined,
    );
    expect(store.getState().error).toBe("red");
  });

  it("proveedoresSelector tipa selectores por campo", () => {
    const store = createProveedoresStore(makeDeps());
    const sel = proveedoresSelector((s) => s.suppliers);
    expect(sel(store.getState())).toEqual([]);
  });
});
