import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const c = createClient(process.env.TEST_SUPABASE_URL, process.env.TEST_SUPABASE_KEY, {
  auth: { persistSession: false },
});
const auth = await c.auth.signInWithPassword({
  email: process.env.TEST_EMAIL,
  password: process.env.TEST_PASSWORD,
});
if (auth.error) throw auth.error;
const branch = "f81f348d-0f6a-476d-be18-f5dc080f6b13";
const listed = await c.rpc("saas_staff_listar", { p_sucursal: branch });
if (listed.error) throw listed.error;
const rows = Array.isArray(listed.data) ? listed.data : (listed.data?.rows ?? []);
const targets = rows.filter((r) => String(r.name ?? "").startsWith("QA Supplier Isolation "));
for (const row of targets) {
  const removed = await c.rpc("saas_staff_eliminar", { p_staff: row.id });
  if (removed.error) throw removed.error;
}
console.log(JSON.stringify({ removed: targets.map((r) => r.id), branch }, null, 2));
