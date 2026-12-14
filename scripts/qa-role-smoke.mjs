import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const password = process.env.TEST_PASSWORD;
const emails = (process.env.TEST_EMAILS ?? "")
  .split(",")
  .map((x) => x.trim())
  .filter(Boolean);
if (!url || !key || !password || emails.length === 0)
  throw new Error("Faltan TEST_SUPABASE_URL, TEST_SUPABASE_KEY, TEST_PASSWORD o TEST_EMAILS");

const protectedTables = [
  "pos_cliente_beneficios",
  "saas_clientes_privados",
  "staff_login_attempts",
];
const results = [];
for (const email of emails) {
  const c = createClient(url, key, { auth: { persistSession: false } });
  const login = await c.auth.signInWithPassword({ email, password });
  if (login.error) {
    results.push({ email, login: false, error: login.error.message });
    continue;
  }
  const user = login.data.user;
  const call = async (name) => {
    const { data, error } = await c.rpc(name);
    return { value: data ?? null, error: error?.message ?? null };
  };
  const role = await call("saas_mi_rol");
  const superadmin = await call("saas_es_superadmin");
  const tenantAdmin = await call("saas_es_tenant_admin");
  const owner = await call("saas_es_dueno");
  const totalScope = await call("saas_alcance_total");
  const direct = {};
  for (const table of protectedTables) {
    const { data, error } = await c.from(table).select("id").limit(1);
    direct[table] = { rows: data?.length ?? 0, error: error?.code ?? null };
  }
  results.push({
    email,
    login: true,
    userId: user?.id ?? null,
    role,
    superadmin,
    tenantAdmin,
    owner,
    totalScope,
    direct,
  });
  await c.auth.signOut();
}
const passed = results.every(
  (r) => r.login && Object.values(r.direct ?? {}).every((x) => x.rows === 0),
);
console.log(
  JSON.stringify(
    {
      passed,
      results,
      note: "Sólo autenticación, RPC de identidad y lecturas directas; no se modificaron datos.",
    },
    null,
    2,
  ),
);
if (!passed) process.exitCode = 1;
