import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const branch = "d2b9f95c-892b-425c-91a8-07b2391b69d7";
const slug = "los-angeles-casa-matriz";
const rut = process.env.QA_RUKA_ENCARGADO_RUT;
const pin = process.env.QA_RUKA_ENCARGADO_PIN;
if (!rut || !pin) throw new Error("Faltan RUT/PIN del encargado QA en el entorno seguro");
const c = createClient(url, key, { auth: { persistSession: false } });
const a = await c.auth.signInWithPassword({
  email: process.env.TEST_EMAIL,
  password: process.env.TEST_PASSWORD,
});
if (a.error) throw a.error;
const login = await c.rpc("staff_login", {
  p_rut: rut,
  p_pin: pin,
  p_sucursal_slug: slug,
});
if (login.error) throw login.error;
const l = Array.isArray(login.data) ? login.data[0] : login.data;
if (l?.error_code) throw new Error(`Login QA rechazado: ${l.error_code}`);
if (!l?.token) throw new Error("No se pudo ingresar con el encargado QA");
const op = createClient(url, key, {
  auth: { persistSession: false },
  global: {
    headers: { "x-pos-token": l.token, "x-pos-sucursal": slug, "x-pos-device": "qa-ruka-cleanup" },
  },
});
const tables =
  (await c.from("restaurant_tables").select("id,code").eq("sucursal_id", branch).limit(500)).data ??
  [];
const ids = new Set(tables.filter((t) => t.code.startsWith("QAR")).map((t) => t.id));
const orders =
  (
    await c
      .from("orders")
      .select("id,table_id,ticket,status")
      .eq("sucursal_id", branch)
      .eq("status", "abierta")
      .limit(500)
  ).data ?? [];
const lines =
  (await c.from("order_lines").select("order_id,qty,unit_price,modifiers").limit(1000)).data ?? [];
const cleaned = [];
for (const o of orders.filter((o) => ids.has(o.table_id))) {
  const subtotal = lines
    .filter((x) => x.order_id === o.id)
    .reduce(
      (s, x) =>
        s +
        (Number(x.unit_price) + (x.modifiers ?? []).reduce((m, v) => m + Number(v.price ?? 0), 0)) *
          Number(x.qty),
      0,
    );
  const r = await op.rpc("pos_checkout", {
    p_token: l.token,
    p_table_id: o.table_id,
    p_method: "efectivo",
    p_discount: 0,
    p_tip: 0,
    p_splits: 1,
    p_charges: [{ method: "efectivo", amount: subtotal }],
    p_received: subtotal,
    p_note: "QA limpieza de pedido abierto",
    p_idempotency_key: `QA-CLEAN-${o.id}`,
  });
  if (r.error) throw new Error(`${o.ticket}: ${r.error.message}`);
  cleaned.push({ ticket: o.ticket, orderId: o.id, subtotal });
}
console.log(JSON.stringify({ cleanedCount: cleaned.length, cleaned }, null, 2));
await c.auth.signOut();
