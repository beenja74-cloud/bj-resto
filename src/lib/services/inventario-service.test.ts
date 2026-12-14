import { describe, expect, it, vi } from "vitest";
import { normalizeInventoryImageUrl } from "@/lib/inventory-image";
import { createInventarioService } from "@/lib/services/inventario-service";

function makeTenantDb() {
  const from = vi.fn((table: string) => ({
    select: vi.fn(() => ({ order: vi.fn(() => ({ table })) })),
    insert: vi.fn((payload: unknown) => ({ table, payload })),
    update: vi.fn((payload: unknown) => ({ eq: vi.fn(() => ({ table, payload })) })),
    delete: vi.fn(() => ({ eq: vi.fn(() => ({ table })) })),
  }));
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
  it("usa exclusivamente el cliente del tenant para todas las operaciones", () => {
    const { db, from } = makeTenantDb();
    const service = createInventarioService({
      slug: "cafe-centro",
      nombre: "Café Centro",
      token: "token-centro",
      deviceId: "device-a",
      deviceName: "Tablet A",
      db,
      key: (base) => `${base}:cafe-centro`,
    });

    service.listar();
    service.agregar({ name: "Café" });
    service.actualizar("item-centro", { image_url: "/manus-storage/cafe.jpg" });
    service.eliminar("item-centro");
    service.recetas();

    const tables = from.mock.calls.map(([table]) => table);
    expect(tables).toEqual([
      "inventory_items",
      "inventory_items",
      "inventory_items",
      "inventory_items",
      "menu_item_recipes",
    ]);
    expect(tables).not.toContain("saas_sucursales");
  });
});
