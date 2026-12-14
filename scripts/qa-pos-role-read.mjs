import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const branch = "los-angeles-casa-matriz";
if (!url || !key || !email || !password)
  throw new Error("Faltan TEST_SUPABASE_URL, TEST_SUPABASE_KEY, TEST_EMAIL o TEST_PASSWORD");

const admin = createClient(url, key, { auth: { persistSession: false } });
const auth = await admin.auth.signInWithPassword({ email, password });
if (auth.error) throw auth.error;
const cases = [
  { label: "garzon-1", pin: "894201" },
  { label: "garzon-2", pin: "894202" },
  { label: "encargado-jefe-sucursal", pin: "894203" },
];
const results = [];
for (const item of cases) {
  const login = await admin.rpc("staff_login", { p_pin: item.pin, p_sucursal_slug: branch });
  if (login.error) throw new Error(`${item.label}: ${login.error.message}`);
  const session = Array.isArray(login.data) ? login.data[0] : login.data;
  if (!session?.token) throw new Error(`${item.label}: no obtuvo token`);
  const c = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: {
        "x-pos-token": session.token,
        "x-pos-sucursal": branch,
        "x-pos-device": `qa-role-read-${item.label}`,
      },
    },
  });
  const read = async (table, columns) => {
    const { data, error } = await c.from(table).select(columns).limit(1);
    return { rows: data?.length ?? 0, error: error?.code ?? null };
  };
  results.push({
    role: item.label,
    staffId: session.staff_id ?? session.staffId ?? null,
    session: { branch: session.sucursal_id ?? session.branch_id ?? null, tokenIssued: true },
    tables: {
      restaurantTables: await read("restaurant_tables", "id,code,sucursal_id"),
      kitchenTickets: await read("kitchen_tickets", "id,status,sucursal_id"),
      menuItems: await read("menu_items", "id,name,sucursal_id"),
    },
  });
}
const passed = results.every((r) => Object.values(r.tables).every((x) => !x.error));
console.log(
  JSON.stringify(
    {
      passed,
      branch,
      results,
      note: "Sólo login POS y lecturas limitadas; no se crearon ni modificaron datos.",
    },
    null,
    2,
  ),
);
if (!passed) process.exitCode = 1;
