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
for (const [name, args] of [
  ["saas_staff_listar", { p_sucursal: "d2b9f95c-892b-425c-91a8-07b2391b69d7" }],
  [
    "saas_staff_crear",
    {
      p_sucursal: "d2b9f95c-892b-425c-91a8-07b2391b69d7",
      p_nombre: "QA-RUKA-E2E Garzon Diag",
      p_rol: "garzon",
      p_pin: "894299",
      p_views: ["mesas", "caja_propia", "cocina", "propinas"],
    },
  ],
  ["saas_staff_listar", { p_sucursal: "d2b9f95c-892b-425c-91a8-07b2391b69d7" }],
]) {
  const r = await c.rpc(name, args);
  console.log(JSON.stringify({ name, data: r.data, error: r.error }, null, 2));
}
await c.auth.signOut();
