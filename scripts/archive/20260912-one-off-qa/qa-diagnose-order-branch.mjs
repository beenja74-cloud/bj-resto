import { createClient } from "@supabase/supabase-js";
const u = process.env.SUPABASE_URL,
  k = process.env.SUPABASE_KEY;
const base = createClient(u, k, { auth: { persistSession: false } });
const { data, error } = await base.rpc("staff_login", {
  p_pin: "710201",
  p_sucursal_slug: "demo-qa-uno-69397d62",
});
if (error) throw error;
const r = Array.isArray(data) ? data[0] : data;
const c = createClient(u, k, {
  auth: { persistSession: false },
  global: {
    headers: {
      "x-pos-token": r.token,
      "x-pos-sucursal": "demo-qa-uno-69397d62",
      "x-pos-device": "qa-one",
    },
  },
});
const actor = await c.rpc("pos_actor", { p_token: r.token });
const order = await c.rpc("pos_open_order", {
  p_token: r.token,
  p_table_id: "0852c67e-3907-49e7-81c6-1874f30d3060",
  p_ticket: `QA-DIAG-${Date.now()}`,
});
console.log(JSON.stringify({ login: { name: r.name, slug: r.sucursal_slug }, actor, order }));
