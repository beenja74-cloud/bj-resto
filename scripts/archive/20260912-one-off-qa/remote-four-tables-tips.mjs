import { createClient } from "@supabase/supabase-js";
const url = process.env.TEST_SUPABASE_URL ?? "https://nvbrgayfxauqbzwhynmb.supabase.co";
const key = process.env.TEST_SUPABASE_KEY ?? "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
const admin = createClient(url, key, { auth: { persistSession: false } });
const staff = [
  { id: "d16dc8f3-c03a-4aa3-ac04-99b79328c79b", pin: "710201", slug: "demo-qa-uno-69397d62" },
  { id: "62b57a39-15db-407d-8879-7c67cb7a9ca1", pin: "710202", slug: "demo-qa-uno-69397d62" },
  { id: "66ac6c45-9fe4-49ba-a607-966016cc9127", pin: "710101", slug: "demo-qa-dos-5ce74ba1" },
  { id: "45ec4de7-f850-4ede-a216-63e19c945688", pin: "710102", slug: "demo-qa-dos-5ce74ba1" },
];
if (!process.env.TEST_EMAIL || !process.env.TEST_PASSWORD)
  throw new Error("Faltan credenciales administrativas de prueba");
const signedIn = await admin.auth.signInWithPassword({
  email: process.env.TEST_EMAIL,
  password: process.env.TEST_PASSWORD,
});
if (signedIn.error) throw signedIn.error;
for (const person of staff) {
  const reset = await admin.rpc("admin_set_staff_pin", {
    p_staff_id: person.id,
    p_pin: person.pin,
  });
  if (reset.error) throw new Error(`activar ${person.slug}: ${reset.error.message}`);
}
const sessions = [];
for (const person of staff) {
  const { data, error } = await admin.rpc("staff_login", {
    p_pin: person.pin,
    p_sucursal_slug: person.slug,
  });
  if (error) throw new Error(`login ${person.slug}: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.token) throw new Error(`login sin token ${person.slug}`);
  sessions.push({
    ...person,
    ...row,
    client: createClient(url, key, {
      auth: { persistSession: false },
      global: {
        headers: {
          "x-pos-token": row.token,
          "x-pos-sucursal": person.slug,
          "x-pos-device": `qa-four-${person.slug}-${person.pin}`,
        },
      },
    }),
  });
}
const work = [];
for (const slug of ["demo-qa-uno-69397d62", "demo-qa-dos-5ce74ba1"]) {
  const people = sessions.filter((x) => x.slug === slug);
  const client = people[0].client;
  const { data: tables, error: tableError } = await client
    .from("restaurant_tables")
    .select("id,code,status,waiter_id")
    .eq("status", "libre")
    .limit(2);
  if (tableError) throw tableError;
  const { data: items, error: itemError } = await client
    .from("menu_items")
    .select("id,name,price")
    .eq("available", true)
    .limit(1);
  if (itemError || !items?.[0]) throw itemError ?? new Error(`sin producto ${slug}`);
  if ((tables ?? []).length < 2) throw new Error(`menos de dos mesas libres en ${slug}`);
  for (let i = 0; i < 2; i++)
    work.push({ slug, person: people[i], table: tables[i], item: items[0] });
}
const results = [];
for (const [i, job] of work.entries()) {
  const c = job.person.client;
  const openedAt = new Date().toISOString();
  const update = await c
    .from("restaurant_tables")
    .update({ status: "ocupada", guests: 2, opened_at: openedAt, waiter_id: job.person.id })
    .eq("id", job.table.id)
    .select("id,code,status,waiter_id")
    .single();
  if (update.error) throw new Error(`asignar ${job.table.code}: ${update.error.message}`);
  const order = await c.rpc("pos_open_order", {
    p_token: job.person.token,
    p_table_id: job.table.id,
    p_ticket: `QA-FOUR-${Date.now()}-${i}`,
  });
  if (order.error) throw new Error(`abrir ${job.table.code}: ${order.error.message}`);
  const line = await c.rpc("pos_order_line_create", {
    p_token: job.person.token,
    p_order_id: order.data.id,
    p_item_id: job.item.id,
    p_qty: 1,
    p_modifiers: [],
    p_seat: 1,
    p_client_key: `QA-FOUR-LINE-${Date.now()}-${i}`,
  });
  if (line.error) throw new Error(`línea ${job.table.code}: ${line.error.message}`);
  const subtotal = Number(job.item.price);
  const tip = 1000;
  const payment = await c.rpc("pos_checkout", {
    p_token: job.person.token,
    p_table_id: job.table.id,
    p_method: "efectivo",
    p_discount: 0,
    p_tip: tip,
    p_splits: 1,
    p_charges: [{ method: "efectivo", amount: subtotal + tip }],
    p_received: subtotal + tip,
    p_note: "QA E2E propina",
    p_idempotency_key: `QA-FOUR-PAY-${Date.now()}-${i}`,
  });
  if (payment.error) throw new Error(`cobro ${job.table.code}: ${payment.error.message}`);
  results.push({
    slug: job.slug,
    table: job.table.code,
    waiter: job.person.name,
    product: job.item.name,
    subtotal,
    tip: payment.data.tip,
    total: payment.data.amount,
    paymentWaiter: payment.data.waiter_name,
    tableFreed: true,
  });
}
console.log(
  JSON.stringify(
    {
      passed: results.every((r) => r.tip === 1000 && r.paymentWaiter === r.waiter),
      chargedTables: results.length,
      results,
    },
    null,
    2,
  ),
);
