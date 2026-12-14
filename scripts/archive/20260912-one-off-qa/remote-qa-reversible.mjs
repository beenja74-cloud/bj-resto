import { createClient } from "@supabase/supabase-js";
const url = process.env.TEST_SUPABASE_URL ?? "https://nvbrgayfxauqbzwhynmb.supabase.co";
const key = process.env.TEST_SUPABASE_KEY ?? "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
if (!email || !password) throw new Error("Faltan credenciales de prueba");
const base = createClient(url, key, { auth: { persistSession: false } });
const auth = await base.auth.signInWithPassword({ email, password });
if (auth.error) throw auth.error;
const { data: branches, error: branchError } = await base
  .from("saas_sucursales")
  .select("id,slug,nombre,activa,archivada")
  .limit(20);
if (branchError) throw branchError;
console.log("BRANCHES", JSON.stringify(branches));
for (const br of branches ?? []) {
  const db = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-pos-sucursal": br.slug } },
  });
  await db.auth.setSession({
    access_token: auth.data.session.access_token,
    refresh_token: auth.data.session.refresh_token,
  });
  const counts = {};
  for (const t of ["sections", "restaurant_tables", "menu_categories", "menu_items", "payments"]) {
    const q = await db.from(t).select("id", { count: "exact", head: true });
    counts[t] = q.error ? { error: q.error.message, code: q.error.code } : q.count;
  }
  console.log("BRANCH_COUNTS", br.slug, JSON.stringify(counts));
  const sec = await db.rpc("pos_sector_crear", {
    p_nombre: "__QA_SECTOR_DELETE__",
    p_mesas: 4,
    p_sillas: 2,
    p_prefijo: "Q",
  });
  console.log(
    "CREATE_SECTOR",
    br.slug,
    JSON.stringify({
      data: sec.data,
      error: sec.error && { code: sec.error.code, message: sec.error.message },
    }),
  );
  if (sec.data) {
    const del = await db.rpc("pos_sector_eliminar", { p_id: sec.data });
    console.log(
      "DELETE_SECTOR",
      br.slug,
      JSON.stringify({
        data: del.data,
        error: del.error && { code: del.error.code, message: del.error.message },
      }),
    );
  }
}
await base.auth.signOut();
