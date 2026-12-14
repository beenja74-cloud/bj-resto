import { createClient } from "@supabase/supabase-js";
const url = process.env.TEST_SUPABASE_URL ?? "https://nvbrgayfxauqbzwhynmb.supabase.co";
const key = process.env.TEST_SUPABASE_KEY ?? "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
const c = createClient(url, key, { auth: { persistSession: false } });
const a = await c.auth.signInWithPassword({
  email: process.env.TEST_EMAIL,
  password: process.env.TEST_PASSWORD,
});
if (a.error) throw a.error;
const branch = "d2b9f95c-892b-425c-91a8-07b2391b69d7";
const out = {};
for (const [name, table, columns] of [
  [
    "tables",
    "restaurant_tables",
    "id,code,status,selfservice,selfservice_tag,sucursal_id,waiter_id",
  ],
  ["items", "menu_items", "id,name,price,available,category_id,sucursal_id"],
  [
    "payments",
    "payments",
    "id,amount,tip,method,waiter_id,waiter_name,sucursal_id,cash_session_id,created_at",
  ],
  ["cash", "cash_sessions", "id,status,opening_amount,closed_at,sucursal_id,opened_by"],
]) {
  const { data, error } = await c.from(table).select(columns).eq("sucursal_id", branch).limit(500);
  out[name] = error
    ? { error: { code: error.code, message: error.message } }
    : { count: data?.length ?? 0, rows: data ?? [] };
}
const roster = await c.rpc("staff_roster", { p_token: null });
out.roster = roster.error
  ? { error: { code: roster.error.code, message: roster.error.message } }
  : {
      count: roster.data?.length ?? 0,
      rows: (roster.data ?? []).filter((x) => x.sucursal_id === branch),
    };
console.log(JSON.stringify(out, null, 2));
await c.auth.signOut();
