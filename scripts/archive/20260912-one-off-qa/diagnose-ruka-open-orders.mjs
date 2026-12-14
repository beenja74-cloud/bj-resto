import { createClient } from "@supabase/supabase-js";
const c = createClient(
  process.env.TEST_SUPABASE_URL ?? "https://nvbrgayfxauqbzwhynmb.supabase.co",
  process.env.TEST_SUPABASE_KEY ?? "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7",
  { auth: { persistSession: false } },
);
const a = await c.auth.signInWithPassword({
  email: process.env.TEST_EMAIL,
  password: process.env.TEST_PASSWORD,
});
if (a.error) throw a.error;
for (const [table, columns] of [
  ["orders", "id,table_id,ticket,status,sucursal_id"],
  ["order_lines", "id,order_id,item_id,qty,unit_price,modifiers"],
  ["restaurant_tables", "id,code,status,sucursal_id"],
]) {
  const q = await c.from(table).select(columns).limit(500);
  console.log(JSON.stringify({ table, data: q.data, error: q.error }, null, 2));
}
await c.auth.signOut();
