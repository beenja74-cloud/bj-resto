/** Mesas y pedidos como servicio del local activo. */

import type { TenantContext } from "@/lib/tenant/context";

export function createMesaService(ctx: TenantContext) {
  return {
    listar: async () => {
      const scope = await ctx.scope();
      return ctx.db
        .from("restaurant_tables")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .order("code");
    },

    listarSecciones: async () => {
      const scope = await ctx.scope();
      return ctx.db
        .from("sections")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .order("sort");
    },

    pedidosAbiertos: async () => {
      const scope = await ctx.scope();
      return ctx.db
        .from("orders")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .eq("status", "abierta")
        .order("created_at");
    },

    cambiarEstado: async (id: string, status: string) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("restaurant_tables")
        .update({ status })
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    asignarGarzon: async (id: string, waiterId: string | null) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("restaurant_tables")
        .update({ waiter_id: waiterId })
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    abrirPedido: async (args: { tableId: string; clientKey?: string | null }) => {
      await ctx.scope();
      return ctx.db.rpc("pos_open_order", {
        p_table_id: args.tableId,
        p_client_key: args.clientKey ?? null,
        p_token: ctx.token,
      });
    },
  };
}

export type MesaService = ReturnType<typeof createMesaService>;
