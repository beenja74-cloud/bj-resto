import { createClient } from "@supabase/supabase-js";
const c = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
  auth: { persistSession: false },
});
const { data, error } = await c.rpc("staff_login", {
  p_pin: "710301",
  p_sucursal_slug: "demo-qa-dos-5ce74ba1",
});
if (error) throw error;
const row = Array.isArray(data) ? data[0] : data;
const { data: actor, error: actorError } = await c.rpc("pos_actor", { p_token: row.token });
console.log(
  JSON.stringify({
    login: { name: row.name, role: row.role, views: row.views, slug: row.sucursal_slug },
    actor,
    actorError: actorError?.message ?? null,
  }),
);
