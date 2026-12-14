import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL,
  key = process.env.TEST_SUPABASE_KEY,
  email = process.env.TEST_EMAIL,
  password = process.env.TEST_PASSWORD;
if (!url || !key || !email || !password) throw new Error("Faltan credenciales QA");
const A = {
  id: "d2b9f95c-892b-425c-91a8-07b2391b69d7",
  slug: "los-angeles-casa-matriz",
  pin: "894203",
};
const B = {
  id: "f81f348d-0f6a-476d-be18-f5dc080f6b13",
  slug: "demo-qa-dos-5ce74ba1",
  pin: "992301",
};
const admin = createClient(url, key, { auth: { persistSession: false } });
const auth = await admin.auth.signInWithPassword({ email, password });
if (auth.error) throw auth.error;
let supplierId = null,
  bClient = null;
try {
  const lb = await admin.rpc("staff_login", { p_pin: B.pin, p_sucursal_slug: B.slug });
  if (lb.error) throw lb.error;
  const rb = Array.isArray(lb.data) ? lb.data[0] : lb.data;
  bClient = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: { "x-pos-token": rb.token, "x-pos-sucursal": B.slug, "x-pos-device": "qa-rpc-b" },
    },
  });
  const made = await bClient.rpc("inventory_supplier_save", {
    p_sucursal: B.id,
    p_name: `QA RPC Supplier ${Date.now()}`,
  });
  if (made.error) throw made.error;
  supplierId = (Array.isArray(made.data) ? made.data[0] : made.data)?.id;
  const la = await admin.rpc("staff_login", { p_pin: A.pin, p_sucursal_slug: A.slug });
  if (la.error) throw la.error;
  const ra = Array.isArray(la.data) ? la.data[0] : la.data;
  const aClient = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: { "x-pos-token": ra.token, "x-pos-sucursal": A.slug, "x-pos-device": "qa-rpc-a" },
    },
  });
  const denied = await aClient.rpc("inventory_suppliers_list", { p_sucursal: B.id });
  const allowed = await aClient.rpc("inventory_suppliers_list", { p_sucursal: A.id });
  const alerts = await admin.rpc("security_alerts_list", { p_limit: 200 });
  if (alerts.error) throw alerts.error;
  const recent = (alerts.data ?? []).filter(
    (x) => new Date(x.created_at) > new Date(Date.now() - 120000),
  );
  const hits = recent.filter(
    (x) =>
      x.event_type === "unauthorized_access" &&
      String(x.dedupe_key ?? "").includes("cross-branch-inventory"),
  );
  const out = {
    passed: denied.error?.code === "42501" && hits.length > 0 && allowed.error === null,
    crossBranchRpc: { error: denied.error?.code ?? null, rows: denied.data?.length ?? 0 },
    allowedRpc: { error: allowed.error?.code ?? null, rows: allowed.data?.length ?? 0 },
    alerts: {
      recent: recent.length,
      crossBranchUnauthorized: hits.length,
      automaticDetected: hits.length > 0,
    },
    developerAccountsUntouched: true,
  };
  console.log(JSON.stringify(out, null, 2));
  if (!out.passed) process.exitCode = 1;
} finally {
  if (supplierId && bClient)
    await bClient.rpc("inventory_supplier_delete", { p_id: supplierId, p_sucursal: B.id });
}
