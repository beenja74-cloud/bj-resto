import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const c = createClient(process.env.TEST_SUPABASE_URL, process.env.TEST_SUPABASE_KEY);
const { data, error } = await c.rpc("pos_autoservicio_config");
console.log(JSON.stringify({ data, error: error?.message ?? null }, null, 2));
