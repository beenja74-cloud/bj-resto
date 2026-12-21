import { describe, expect, it, vi } from "vitest";
import { normalizeInventoryImageUrl } from "@/lib/inventory-image";
import { createInventarioService } from "@/lib/services/inventario-service";

function makeTenantDb() {
  const from = vi.fn((table: string) => {
    const query: any = { table };
    for (const method of ["select", "order", "eq", "gte", "limit"]) {
      query[method] = vi.fn(() => query);
    }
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

    const queries = from.mock.results.map((result) => result.value as any);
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
