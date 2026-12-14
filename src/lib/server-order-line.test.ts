import { describe, expect, it } from "vitest";
import { buildServerOrderLineRpc } from "@/lib/server-order-line";

describe("server-side order line contract", () => {
  it("envía identidad, cantidad, modificadores, asiento y client_key", () => {
    const op = buildServerOrderLineRpc({
      orderId: "order-1",
      itemId: "item-1",
      qty: 2,
      modifiers: [{ id: "extra", price: 900 }],
      seat: 3,
      clientKey: "line-1",
    });

    expect(op.fn).toBe("pos_order_line_create");
    expect(op.withToken).toBe(true);
    expect(op.args).toEqual({
      p_order_id: "order-1",
      p_item_id: "item-1",
      p_qty: 2,
      p_modifiers: [{ id: "extra", price: 900 }],
      p_seat: 3,
      p_client_key: "line-1",
    });
    expect(op.args).not.toHaveProperty("p_price");
    expect(op.args).not.toHaveProperty("p_unit_price");
  });

  it("mantiene la misma client_key para que los reintentos sean idempotentes", () => {
    const first = buildServerOrderLineRpc({
      orderId: "order-1",
      itemId: "item-1",
      qty: 1,
      modifiers: [],
      seat: null,
      clientKey: "stable-operation-id",
    });
    const retry = buildServerOrderLineRpc({
      orderId: "order-1",
      itemId: "item-1",
      qty: 1,
      modifiers: [],
      seat: null,
      clientKey: "stable-operation-id",
    });

    expect(retry.args.p_client_key).toBe(first.args.p_client_key);
  });
});
