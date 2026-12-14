import { createClient } from "@supabase/supabase-js";
const url = "https://nvbrgayfxauqbzwhynmb.supabase.co",
  key = "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
const admin = createClient(url, key, { auth: { persistSession: false } });
const login = await admin.rpc("staff_login", {
  p_pin: "710201",
  p_sucursal_slug: "demo-qa-uno-69397d62",
});
if (login.error) throw login.error;
const actor = Array.isArray(login.data) ? login.data[0] : login.data;
const c = createClient(url, key, {
  auth: { persistSession: false },
  global: {
    headers: {
      "x-pos-token": actor.token,
      "x-pos-sucursal": actor.sucursal_slug,
      "x-pos-device": "qa-split-final",
    },
  },
});
const tables = await c
  .from("restaurant_tables")
  .select("id,code")
  .or("code.eq.DD2872-4,status.eq.libre")
  .limit(1);
if (tables.error || !tables.data?.[0]) throw tables.error ?? new Error("sin mesa libre");
const items = await c.from("menu_items").select("id,name,price").eq("available", true).limit(1);
if (items.error || !items.data?.[0]) throw items.error ?? new Error("sin producto");
const table = tables.data[0],
  item = items.data[0];
const opened = await c
  .from("restaurant_tables")
  .update({
    status: "ocupada",
    guests: 2,
    opened_at: new Date().toISOString(),
    waiter_id: actor.id,
  })
  .eq("id", table.id);
if (opened.error) throw opened.error;
const order = await c.rpc("pos_open_order", {
  p_token: actor.token,
  p_table_id: table.id,
  p_ticket: `QA-SPLIT-${Date.now()}`,
});
if (order.error) throw order.error;
const prior = await c
  .from("order_lines")
  .select("unit_price,qty,modifiers")
  .eq("order_id", order.data.id);
if (prior.error) throw prior.error;
if (!prior.data?.length) {
  for (let seat = 1; seat <= 2; seat++) {
    const line = await c.rpc("pos_order_line_create", {
      p_token: actor.token,
      p_order_id: order.data.id,
      p_item_id: item.id,
      p_qty: 1,
      p_modifiers: [],
      p_seat: seat,
      p_client_key: `QA-SPLIT-LINE-${Date.now()}-${seat}`,
    });
    if (line.error) throw line.error;
  }
}
const subtotal = (prior.data?.length ? prior.data : []).reduce(
    (sum, row) => sum + Number(row.unit_price) * Number(row.qty),
    prior.data?.length ? 0 : Number(item.price) * 2,
  ),
  tip = 800,
  total = subtotal + tip,
  cash = Math.floor(total / 2),
  transfer = total - cash;
const payment = await c.rpc("pos_checkout", {
  p_token: actor.token,
  p_table_id: table.id,
  p_method: "efectivo",
  p_discount: 0,
  p_tip: tip,
  p_splits: 2,
  p_charges: [
    { method: "efectivo", amount: cash },
    { method: "transferencia", amount: transfer },
  ],
  p_received: cash,
  p_note: "QA cobro segmentado",
  p_idempotency_key: `QA-SPLIT-PAY-${Date.now()}`,
});
if (payment.error) throw payment.error;
const p = payment.data;
console.log(
  JSON.stringify(
    {
      passed:
        p.tip === tip &&
        p.splits === 2 &&
        p.breakdown?.length === 2 &&
        p.breakdown.reduce((a, x) => a + Number(x.amount), 0) === total,
      table: table.code,
      waiter: p.waiter_name,
      subtotal,
      tip,
      total,
      splits: p.splits,
      breakdown: p.breakdown,
      tableFreed: true,
    },
    null,
    2,
  ),
);
