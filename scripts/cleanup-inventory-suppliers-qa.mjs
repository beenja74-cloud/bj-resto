import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const staffRut = process.env.TEST_STAFF_RUT;
if (!staffRut) throw new Error("Falta TEST_STAFF_RUT de fixture QA");
const c = createClient(process.env.TEST_SUPABASE_URL, process.env.TEST_SUPABASE_KEY, {
  auth: { persistSession: false },
});
const a = await c.auth.signInWithPassword({
  email: process.env.TEST_EMAIL,
  password: process.env.TEST_PASSWORD,
});
if (a.error) throw a.error;
const branch = process.env.TEST_BRANCH_ID ?? "d2b9f95c-892b-425c-91a8-07b2391b69d7";
const slug = process.env.TEST_BRANCH_SLUG ?? "los-angeles-casa-matriz";
const l = await c.rpc("staff_login", {
  p_rut: staffRut,
  p_pin: process.env.TEST_STAFF_PIN ?? "894203",
  p_sucursal_slug: slug,
});
if (l.error) throw l.error;
const loginRow = Array.isArray(l.data) ? l.data[0] : l.data;
if (loginRow?.error_code) throw new Error(`Login QA rechazado: ${loginRow.error_code}`);
const token = loginRow?.token;
const db = createClient(process.env.TEST_SUPABASE_URL, process.env.TEST_SUPABASE_KEY, {
  auth: { persistSession: false },
  global: {
    headers: {
      "x-pos-token": token,
      "x-pos-sucursal": slug,
      "x-pos-device": `qa-cleanup-${Date.now()}`,
    },
  },
});
const suppliers = await db
  .from("inventory_suppliers")
  .select("id")
  .eq("sucursal_id", branch)
  .like("name", "QA-PROV-%")
  .limit(100);
if (suppliers.error) throw suppliers.error;
for (const s of suppliers.data ?? []) {
  const purchases = await db
    .from("inventory_purchases")
    .select("id")
    .eq("supplier_id", s.id)
    .eq("sucursal_id", branch)
    .limit(100);
  for (const p of purchases.data ?? []) {
    await db
      .from("inventory_deliveries")
      .delete()
      .eq("purchase_id", p.id)
      .eq("sucursal_id", branch);
    await db.from("inventory_purchases").delete().eq("id", p.id).eq("sucursal_id", branch);
  }
  await db.rpc("inventory_supplier_delete", { p_id: s.id, p_sucursal: branch });
}
const items = await db
  .from("inventory_items")
  .select("id")
  .eq("sucursal_id", branch)
  .like("name", "QA-PROV-%")
  .limit(100);
for (const i of items.data ?? [])
  await db.from("inventory_items").delete().eq("id", i.id).eq("sucursal_id", branch);
console.log(
  JSON.stringify({
    cleanedSuppliers: suppliers.data?.length ?? 0,
    cleanedItems: items.data?.length ?? 0,
  }),
);
