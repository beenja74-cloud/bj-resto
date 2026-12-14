import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_KEY;
const tables = ["saas_sucursales", "restaurant_tables", "menu_items", "cash_sessions", "payments"];

if (!url || !key) {
  console.error("Faltan SUPABASE_URL y/o SUPABASE_KEY.");
  process.exit(2);
}

const client = createClient(url, key, { auth: { persistSession: false } });
const health = await fetch(`${url}/auth/v1/health`, {
  headers: { apikey: key },
});

const readableTables = [];
for (const table of tables) {
  const { error } = await client.from(table).select("id").limit(1);
  if (!error) readableTables.push(table);
}

const result = {
  ok: health.ok && readableTables.length === tables.length,
  authHealthStatus: health.status,
  checkedTables: tables,
  readableTables,
};

console.log(JSON.stringify(result, null, 2));
if (!result.ok) process.exit(1);
