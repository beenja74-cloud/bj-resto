/**
 * Motor de cocina (Fase 5): consume contratos de pedidos/productos, no el
 * store compartido. Tablas reales: kitchen_tickets, order_lines,
 * inventory_movements, inventory_items (con scope tenant/sucursal siempre).
 */
import type { TenantContext } from "@/lib/tenant/context";

export function createCocinaService(ctx: TenantContext) {
  return {
    /** Comandas visibles para la estación (pendiente/listo). */
    listar: async (station?: string) => {
      const scope = await ctx.scope();
      let q = ctx.db
        .from("kitchen_tickets")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .in("status", ["pendiente", "listo"])
        .order("created_at", { ascending: true });
      if (station) q = q.eq("station", station);
      return q;
    },

    /** Upsert por batch_id: reintentar el envío nunca duplica la comanda. */
    upsertComanda: async (rows: Record<string, unknown>[]) => {
      const scope = await ctx.scope();
      const safe = rows.map((r) => ({
        ...r,
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
      }));
      return ctx.db
        .from("kitchen_tickets")
        .upsert(safe, { onConflict: "batch_id", ignoreDuplicates: true });
    },

    /** Marca líneas como enviadas (id real o client_key local). */
    marcarEnviadas: async (lineIds: string[], sentAt: string) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("order_lines")
        .update({ sent: true, sent_at: sentAt })
        .in("id", lineIds)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    /** Avance de estado con entrega (líneas + delivered_by_* tolerantes). */
    actualizar: async (id: string, patch: Record<string, unknown>) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("kitchen_tickets")
        .update(patch)
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },
  };
}

export type CocinaService = ReturnType<typeof createCocinaService>;
