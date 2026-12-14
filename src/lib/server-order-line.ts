export interface ServerOrderLineInput {
  orderId: string;
  itemId: string;
  qty: number;
  modifiers: unknown;
  seat: number | null;
  clientKey: string;
}

/**
 * Contrato único para crear líneas: el cliente envía identidad, cantidad y
 * modificadores; nombre y precio se resuelven dentro de PostgreSQL.
 */
export function buildServerOrderLineRpc(input: ServerOrderLineInput) {
  return {
    fn: "pos_order_line_create" as const,
    args: {
      p_order_id: input.orderId,
      p_item_id: input.itemId,
      p_qty: input.qty,
      p_modifiers: input.modifiers,
      p_seat: input.seat,
      p_client_key: input.clientKey,
    },
    withToken: true as const,
    label: "Línea de pedido con precio servidor",
  };
}
