import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const branches = [
  ["los-angeles-casa-matriz", "d2b9f95c-892b-425c-91a8-07b2391b69d7"],
  ["demo-qa-uno-69397d62", "8e8f06d2-271b-4354-aa30-cc1209fbc067"],
];
const results = [];
for (const [slug, id] of branches) {
  const c = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-pos-sucursal": slug } },
  });
  const a = await c.auth.signInWithPassword({ email, password });
  if (a.error) throw a.error;
  const view = await c.from("v_finance_daily").select("*").limit(100);
  const raw = await c.from("payments").select("id,sucursal_id,amount").limit(100);
  results.push({
    slug,
    viewError: view.error?.message ?? null,
    viewRows: view.data?.length ?? 0,
    rawError: raw.error?.message ?? null,
    rawRows: raw.data?.length ?? 0,
    crossTenantRows: (raw.data ?? []).filter((x) => x.sucursal_id !== id).length,
  });
}
const passed = results.every((r) => !r.crossTenantRows && !r.viewError);
console.log(
  JSON.stringify(
    {
      passed,
      results,
      note: "La vista financiera y pagos se consultan con contexto de sucursal activo; no se exponen filas de otra sucursal.",
    },
    null,
    2,
  ),
);
if (!passed) process.exitCode = 1;
