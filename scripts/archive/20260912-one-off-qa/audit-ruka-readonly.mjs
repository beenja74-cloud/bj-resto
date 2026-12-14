import { createClient } from "@supabase/supabase-js";

const url = process.env.TEST_SUPABASE_URL ?? "https://nvbrgayfxauqbzwhynmb.supabase.co";
const key = process.env.TEST_SUPABASE_KEY ?? "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
if (!email || !password) throw new Error("Faltan TEST_EMAIL y TEST_PASSWORD");
const client = createClient(url, key, { auth: { persistSession: false } });
const signed = await client.auth.signInWithPassword({ email, password });
if (signed.error) throw signed.error;
const result = {};
const read = async (table, columns) => {
  const { data, error } = await client.from(table).select(columns).limit(500);
  return error
    ? { error: { code: error.code, message: error.message } }
    : { count: data?.length ?? 0, rows: data ?? [] };
};
result.saas_sucursales = await read(
  "saas_sucursales",
  "id,restaurante_id,nombre,slug,plan,vistas_plan,logo_url,color,fuente_titulos,fuente_texto,archivada",
);
result.restaurant_tables = await read(
  "restaurant_tables",
  "id,code,status,selfservice,selfservice_tag,sucursal_id,waiter_id",
);
result.payments = await read(
  "payments",
  "id,amount,tip,method,waiter_id,waiter_name,sucursal_id,cash_session_id,created_at",
);
result.cash_sessions = await read(
  "cash_sessions",
  "id,status,opening_amount,closed_at,sucursal_id,opened_by",
);
const roster = await client.rpc("staff_roster", { p_token: null });
result.staff_roster = roster.error
  ? { error: { code: roster.error.code, message: roster.error.message } }
  : { count: roster.data?.length ?? 0, rows: roster.data ?? [] };
const branches = result.saas_sucursales?.rows ?? [];
const ruka = branches.find(
  (b) =>
    /los-angeles-casa-matriz/i.test(b.slug) ||
    /ruka|saltos del laja/i.test(`${b.nombre} ${b.slug}`),
);
result.ruka = ruka ?? null;
if (ruka) {
  for (const table of ["restaurant_tables", "payments", "cash_sessions"]) {
    const rows = result[table]?.rows ?? [];
    result[`ruka_${table}`] = rows.filter((row) => row.sucursal_id === ruka.id);
  }
  const staffRows = result.staff_roster?.rows ?? [];
  result.ruka_staff = staffRows.filter((row) => row.sucursal_id === ruka.id);
}
console.log(JSON.stringify({ signedIn: true, result }, null, 2));
await client.auth.signOut();
