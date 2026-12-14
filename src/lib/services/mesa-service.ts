/** Mesas y pedidos como servicio del local activo. */

import type { TenantContext } from "@/lib/tenant/context";

export function createMesaService(ctx: TenantContext) {
  return {
    listar: () => ctx.db.from("restaurant_tables").select("*").order("code"),

    listarSecciones: () => ctx.db.from("sections").select("*").order("sort"),

    pedidosAbiertos: () =>
      ctx.db.from("orders").select("*").eq("status", "abierta").order("created_at"),

    cambiarEstado: (id: string, status: string) =>
      ctx.db.from("restaurant_tables").update({ status }).eq("id", id),

    asignarGarzon: (id: string, waiterId: string | null) =>
      ctx.db.from("restaurant_tables").update({ waiter_id: waiterId }).eq("id", id),

    abrirPedido: (args: { tableId: string; clientKey?: string | null }) =>
      ctx.db.rpc("pos_open_order", {
        p_table_id: args.tableId,
        p_client_key: args.clientKey ?? null,
        p_token: ctx.token,
      }),
  };
}

export type MesaService = ReturnType<typeof createMesaService>;
