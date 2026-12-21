/** Inventario como servicio del local activo. */

import type { TenantContext } from "@/lib/tenant/context";

export function createInventarioService(ctx: TenantContext) {
  return {
    listar: async () => {
      const scope = await ctx.scope();
      return ctx.db
        .from("inventory_items")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .order("name");
    },

    agregar: async (item: Record<string, unknown>) => {
      const scope = await ctx.scope();
      return ctx.db.from("inventory_items").insert({
        ...item,
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
      });
    },

    actualizar: async (id: string, cambios: Record<string, unknown>) => {
      const scope = await ctx.scope();
      const { tenant_id: _tenantId, sucursal_id: _sucursalId, ...patch } = cambios;
      return ctx.db
        .from("inventory_items")
        .update(patch)
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    eliminar: async (id: string) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("inventory_items")
        .delete()
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    recetas: async () => {
      const scope = await ctx.scope();
      return ctx.db
        .from("menu_item_recipes")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },
  };
}

export type InventarioService = ReturnType<typeof createInventarioService>;
