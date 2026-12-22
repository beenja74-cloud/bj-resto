/**
 * Motor de carta/catálogo (Fase 5): lectura temprano, escrituras bajo
 * administración. Tablas reales: menu_categories, menu_items (siempre con
 * tenant_id + sucursal_id resueltos en servidor).
 */
import type { TenantContext } from "@/lib/tenant/context";

export function createCartaService(ctx: TenantContext) {
  return {
    categorias: async () => {
      const scope = await ctx.scope();
      return ctx.db
        .from("menu_categories")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .order("sort");
    },

    productos: async () => {
      const scope = await ctx.scope();
      return ctx.db
        .from("menu_items")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .order("name");
    },

    crearCategoria: async (args: { name: string; sort?: number }) => {
      const scope = await ctx.scope();
      return ctx.db.from("menu_categories").insert({
        name: args.name,
        sort: args.sort ?? 0,
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
      });
    },

    eliminarCategoria: async (id: string) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("menu_categories")
        .delete()
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    crearProducto: async (item: Record<string, unknown>) => {
      const scope = await ctx.scope();
      return ctx.db.from("menu_items").insert({
        ...item,
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
      });
    },

    actualizarProducto: async (id: string, patch: Record<string, unknown>) => {
      const scope = await ctx.scope();
      const { tenant_id: _t, sucursal_id: _s, ...rest } = patch;
      return ctx.db
        .from("menu_items")
        .update(rest)
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    eliminarProducto: async (id: string) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("menu_items")
        .delete()
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },
  };
}

export type CartaService = ReturnType<typeof createCartaService>;
