/** Inventario como servicio del local activo. */

import type { TenantContext } from "@/lib/tenant/context";

export function createInventarioService(ctx: TenantContext) {
  return {
    listar: () => ctx.db.from("inventory_items").select("*").order("name"),

    agregar: (item: Record<string, unknown>) => ctx.db.from("inventory_items").insert(item),

    actualizar: (id: string, cambios: Record<string, unknown>) =>
      ctx.db.from("inventory_items").update(cambios).eq("id", id),

    eliminar: (id: string) => ctx.db.from("inventory_items").delete().eq("id", id),

    recetas: () => ctx.db.from("menu_item_recipes").select("*"),
  };
}

export type InventarioService = ReturnType<typeof createInventarioService>;
