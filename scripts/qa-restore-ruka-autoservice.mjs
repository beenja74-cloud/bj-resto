import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const c = createClient(process.env.TEST_SUPABASE_URL, process.env.TEST_SUPABASE_KEY, {
  auth: { persistSession: false },
});
const a = await c.auth.signInWithPassword({
  email: process.env.TEST_EMAIL,
  password: process.env.TEST_PASSWORD,
});
if (a.error) throw a.error;
const branch = "d2b9f95c-892b-425c-91a8-07b2391b69d7";
const { data, error } = await c
  .from("carta_theme")
  .update({ selfservice_enabled: false, selfservice_all_tables: false })
  .eq("sucursal_id", branch)
  .select("id,sucursal_id,selfservice_enabled,selfservice_all_tables");
if (error) throw error;
console.log(JSON.stringify({ restored: data }, null, 2));
