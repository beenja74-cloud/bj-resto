import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const pin = process.env.TEST_STAFF_PIN ?? "894203";
const rut = process.env.TEST_STAFF_RUT;
const branch = process.env.TEST_BRANCH_SLUG ?? "los-angeles-casa-matriz";
if (!url || !key || !email || !password || !rut)
  throw new Error("Faltan credenciales de QA o TEST_STAFF_RUT");
const base = createClient(url, key, { auth: { persistSession: false } });
const auth = await base.auth.signInWithPassword({ email, password });
if (auth.error) throw auth.error;
const login = await base.rpc("staff_login", {
  p_rut: rut,
  p_pin: pin,
  p_sucursal_slug: branch,
});
if (login.error) throw login.error;
const session = Array.isArray(login.data) ? login.data[0] : login.data;
if (session?.error_code) throw new Error(`Login QA rechazado: ${session.error_code}`);
if (!session?.token) throw new Error("No se obtuvo sesión del jefe QA");
const c = createClient(url, key, {
  auth: { persistSession: false },
  global: {
    headers: {
      "x-pos-token": session.token,
      "x-pos-sucursal": branch,
      "x-pos-device": `qa-chief-e2e-${Date.now()}`,
    },
  },
});
const read = async (table, columns, filter) => {
  let q = c.from(table).select(columns).limit(5);
  if (filter) q = q.eq(filter.column, filter.value);
  const { data, error } = await q;
  return { rows: data?.length ?? 0, error: error?.code ?? null, message: error?.message ?? null };
};
const allowed = {
  tables: await read("restaurant_tables", "id,code,sucursal_id"),
  kitchen: await read("kitchen_tickets", "id,status,sucursal_id"),
  menu: await read("menu_items", "id,name,sucursal_id"),
  inventory: await read("inventory_items", "id,name,stock,sucursal_id"),
};
const crossBranch = await read("menu_items", "id,sucursal_id", {
  column: "sucursal_id",
  value: "8e8f06d2-271b-4354-aa30-cc1209fbc067",
});
const internal = await read("saas_clientes_privados", "id");
const deniedDirect = [crossBranch.rows === 0, internal.error !== null && internal.rows === 0];
const passed = Object.values(allowed).every((x) => x.error === null) && deniedDirect.every(Boolean);
console.log(
  JSON.stringify(
    {
      passed,
      role: "encargado",
      branch,
      tokenIssued: true,
      allowed,
      isolation: { crossBranch, internalTable: internal, passed: deniedDirect.every(Boolean) },
      readOnly: true,
      developerAccountsUntouched: true,
    },
    null,
    2,
  ),
);
if (!passed) process.exitCode = 1;
