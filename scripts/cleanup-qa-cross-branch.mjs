import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const required = ["TEST_SUPABASE_URL", "TEST_SUPABASE_KEY", "QA_ADMIN_EMAIL", "QA_ADMIN_PASSWORD"];
for (const name of required) if (!process.env[name]) throw new Error(`Falta variable ${name}`);
const client = createClient(process.env.TEST_SUPABASE_URL, process.env.TEST_SUPABASE_KEY, {
  auth: { persistSession: false },
});
const login = await client.auth.signInWithPassword({
  email: process.env.QA_ADMIN_EMAIL,
  password: process.env.QA_ADMIN_PASSWORD,
});
if (login.error) throw login.error;
const names = ["QA_CROSS_BRANCH_STAFF_A", "QA_CROSS_BRANCH_STAFF_B"];
const rows = await client.from("saas_staff").select("id,nombre").in("nombre", names).limit(20);
if (rows.error) throw rows.error;
for (const row of rows.data ?? []) {
  const result = await client.rpc("saas_staff_eliminar", { p_staff: row.id });
  if (result.error) throw result.error;
  console.log(JSON.stringify({ action: "deleted", staffId: row.id, name: row.nombre }));
}
console.log("QA_CLEANUP_COMPLETED");
