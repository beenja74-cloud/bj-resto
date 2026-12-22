/**
 * Motor de pedidos (Fase 5): contratos de entrada/salida validados con Zod.
 * Precios, descuentos y disponibilidad se recalculan/valida en servidor:
 * este adaptador sólo envía identidad, cantidad y modificadores.
 * Firmas reales: pos_open_order, pos_order_line_create, pos_remove_order_line
 * (migraciones 20261221180000, 20261222140000, 20261222150000).
 */
import {
  openOrderInputSchema,
  orderLineCreateInputSchema,
  removeOrderLineInputSchema,
} from "@/contracts/pos";
import type { TenantContext } from "@/lib/tenant/context";

export function createPedidoService(ctx: TenantContext) {
  return {
    /** Abre (o se suma a) el pedido de la mesa. `pos_open_order` es idempotente por mesa. */
    abrir: async (args: { tableId: string; orderId?: string; ticket?: string }) => {
      const input = openOrderInputSchema.parse({
        token: ctx.token ?? "",
        tableId: args.tableId,
        orderId: args.orderId,
        ticket: args.ticket,
      });
      await ctx.scope();
      return ctx.db.rpc("pos_open_order", {
        p_token: input.token,
        p_table_id: input.tableId,
        p_order_id: input.orderId ?? null,
        p_ticket: input.ticket ?? null,
      });
    },

    /** Crea una línea con precio de servidor; `clientKey` estable deduplica reintentos. */
    crearLinea: async (args: {
      orderId: string;
      itemId: string;
      qty: number;
      modifiers?: unknown;
      seat?: number | null;
      clientKey?: string;
    }) => {
      const input = orderLineCreateInputSchema.parse({
        token: ctx.token ?? "",
        orderId: args.orderId,
        itemId: args.itemId,
        qty: args.qty,
        modifiers: args.modifiers ?? [],
        seat: args.seat ?? null,
        clientKey: args.clientKey,
      });
      await ctx.scope();
      return ctx.db.rpc("pos_order_line_create", {
        p_token: input.token,
        p_order_id: input.orderId,
        p_item_id: input.itemId,
        p_qty: input.qty,
        p_modifiers: input.modifiers ?? [],
        p_seat: input.seat ?? null,
        p_client_key: input.clientKey ?? null,
      });
    },

    /** Anula una línea con motivo auditado en servidor. */
    eliminarLinea: async (args: { lineId: string; reason: string }) => {
      const input = removeOrderLineInputSchema.parse({
        token: ctx.token ?? "",
        lineId: args.lineId,
        reason: args.reason,
      });
      await ctx.scope();
      return ctx.db.rpc("pos_remove_order_line", {
        p_token: input.token,
        p_line_id: input.lineId,
        p_reason: input.reason,
      });
    },
  };
}

export type PedidoService = ReturnType<typeof createPedidoService>;
