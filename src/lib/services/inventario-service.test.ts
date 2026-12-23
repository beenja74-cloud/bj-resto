import { describe, expect, it, vi } from "vitest";
import { normalizeInventoryImageUrl } from "@/lib/inventory-image";
import { createInventarioService } from "@/lib/services/inventario-service";

type MockQuery = {
  table: string;
  payload?: unknown;
  select: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  gte: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
};

function makeTenantDb() {
  const from = vi.fn((table: string) => {
    const query = { table } as MockQuery;
    query.select = vi.fn(() => query);
    query.order = vi.fn(() => query);
    query.eq = vi.fn(() => query);
    query.gte = vi.fn(() => query);
    query.limit = vi.fn(() => query);
    query.insert = vi.fn((payload: unknown) => {
      query.payload = payload;
      return query;
    });
    query.update = vi.fn((payload: unknown) => {
      query.payload = payload;
      return query;
    });
    query.delete = vi.fn(() => query);
    return query;
  });
  return { db: { from } as never, from };
}

describe("inventario: enlaces de imágenes", () => {
  it("acepta enlaces web y rutas internas de almacenamiento", () => {
    expect(normalizeInventoryImageUrl(" https://cdn.example.com/cafe.jpg ")).toBe(
      "https://cdn.example.com/cafe.jpg",
    );
    expect(normalizeInventoryImageUrl("/manus-storage/cafe.jpg")).toBe("/manus-storage/cafe.jpg");
  });

  it("rechaza esquemas ejecutables o enlaces inválidos", () => {
    expect(normalizeInventoryImageUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeInventoryImageUrl("data:image/svg+xml,<svg></svg>")).toBeNull();
    expect(normalizeInventoryImageUrl("no es un enlace")).toBeNull();
  });
});

describe("inventario: aislamiento por contexto", () => {
  it("filtra todas las operaciones con tenant y sucursal resueltos por servidor", async () => {
    const { db, from } = makeTenantDb();
    const scope = vi.fn().mockResolvedValue({
      tenantId: "tenant-centro",
      sucursalId: "sucursal-centro",
      slug: "cafe-centro",
    });
    const service = createInventarioService({
      slug: "cafe-centro",
      nombre: "Café Centro",
      token: "token-centro",
      deviceId: "device-a",
      deviceName: "Tablet A",
      db,
      scope,
      key: (base) => `${base}:cafe-centro`,
    });

    await service.listar();
    await service.agregar({ name: "Café", tenant_id: "otro-tenant", sucursal_id: "otra" });
    await service.actualizar("item-centro", {
      image_url: "/manus-storage/cafe.jpg",
      tenant_id: "otro-tenant",
      sucursal_id: "otra",
    });
    await service.eliminar("item-centro");
    await service.recetas();

    const tables = from.mock.calls.map(([table]) => table);
    expect(tables).toEqual([
      "inventory_items",
      "inventory_items",
      "inventory_items",
      "inventory_items",
      "menu_item_recipes",
    ]);
    expect(tables).not.toContain("saas_sucursales");
    expect(scope).toHaveBeenCalledTimes(5);

    const queries = from.mock.results.map((result) => result.value as MockQuery);
    expect(queries[1]!.payload).toMatchObject({
      name: "Café",
      tenant_id: "tenant-centro",
      sucursal_id: "sucursal-centro",
    });
    expect(queries[2]!.payload).toEqual({ image_url: "/manus-storage/cafe.jpg" });
    for (const index of [0, 2, 3, 4]) {
      const query = queries[index]!;
      expect(query.eq).toHaveBeenCalledWith("tenant_id", "tenant-centro");
      expect(query.eq).toHaveBeenCalledWith("sucursal_id", "sucursal-centro");
    }
  });

  it("no consulta si no puede resolver una sucursal operativa", async () => {
    const { db, from } = makeTenantDb();
    const service = createInventarioService({
      slug: "archivada",
      nombre: "Archivada",
      token: "token-archivado",
      deviceId: "device-a",
      deviceName: "Tablet A",
      db,
      scope: vi.fn().mockRejectedValue(new Error("Sucursal no operativa")),
      key: (base) => `${base}:archivada`,
    });

    await expect(service.listar()).rejects.toThrow("Sucursal no operativa");
    expect(from).not.toHaveBeenCalled();
  });
});

describe("inventario: proveedores y compras sobre RPC existentes", () => {
  function makeService(
    scope = vi.fn().mockResolvedValue({
      tenantId: "tenant-centro",
      sucursalId: "sucursal-centro",
      sucursalSlug: "cafe-centro",
    }),
  ) {
    const rpc = vi.fn(async (_name: string, _args: Record<string, unknown>) => ({
      data: null,
      error: null,
    }));
    const service = createInventarioService({
      slug: "cafe-centro",
      nombre: "Café Centro",
      token: "token-centro",
      deviceId: "device-a",
      deviceName: "Tablet A",
      db: { rpc } as never,
      scope,
      key: (base) => `${base}:cafe-centro`,
    });
    return { service, rpc, scope };
  }

  it("envía siempre la sucursal resuelta en servidor a cada RPC", async () => {
    const { service, rpc, scope } = makeService();
    await service.proveedores.listar();
    await service.compras.listar();
    await service.proveedores.guardar({ name: "  Coca-Cola  ", phone: "" });
    await service.proveedores.eliminar("prov-1");
    await service.compras.crear({
      supplierId: "prov-1",
      lines: [{ inventoryItemId: "insumo-1", qty: 2, unitCost: 500, description: "Bebida" }],
      invoice: "F-10",
    });
    await service.compras.recibir("compra-1", { receivedBy: "inventario" });

    expect(rpc.mock.calls.map(([name]) => name)).toEqual([
      "inventory_suppliers_list",
      "inventory_purchases_list",
      "inventory_supplier_save",
      "inventory_supplier_delete",
      "inventory_purchase_create",
      "inventory_purchase_receive",
    ]);
    for (const call of rpc.mock.calls as unknown as Array<[string, Record<string, unknown>]>) {
      expect(call[1]["p_sucursal"]).toBe("sucursal-centro");
    }
    expect(scope).toHaveBeenCalledTimes(6);
    const save = (rpc.mock.calls as unknown as Array<[string, Record<string, unknown>]>)[2]![1];
    expect(save).toMatchObject({ p_id: null, p_name: "Coca-Cola", p_phone: null, p_active: true });
    const create = (rpc.mock.calls as unknown as Array<[string, Record<string, unknown>]>)[4]![1];
    expect(create).toMatchObject({
      p_supplier: "prov-1",
      p_invoice: "F-10",
      p_created_by: "inventario",
      p_lines: [{ inventory_item_id: "insumo-1", qty: 2, unit_cost: 500, description: "Bebida" }],
    });
  });

  it("valida entradas antes de tocar el servidor", async () => {
    const { service, rpc } = makeService();
    await expect(service.proveedores.guardar({ name: " a " })).rejects.toThrow();
    await expect(
      service.compras.crear({
        supplierId: "prov-1",
        lines: [{ inventoryItemId: "i1", qty: 0, unitCost: 10 }],
      }),
    ).rejects.toThrow();
    await expect(
      service.compras.crear({
        supplierId: "prov-1",
        lines: [{ inventoryItemId: "i1", qty: 1, unitCost: -1 }],
      }),
    ).rejects.toThrow();
    await expect(service.compras.crear({ supplierId: "prov-1", lines: [] })).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sin sucursal operativa no llama ningún RPC", async () => {
    const { service, rpc } = makeService(
      vi.fn().mockRejectedValue(new Error("Sucursal no operativa")),
    );
    await expect(service.proveedores.listar()).rejects.toThrow("Sucursal no operativa");
    await expect(service.compras.recibir("compra-1")).rejects.toThrow("Sucursal no operativa");
    expect(rpc).not.toHaveBeenCalled();
  });
});
