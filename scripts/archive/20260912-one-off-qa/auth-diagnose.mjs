import { createClient } from "@supabase/supabase-js";

const url = process.env.TEST_SUPABASE_URL ?? "https://nvbrgayfxauqbzwhynmb.supabase.co";
const key = process.env.TEST_SUPABASE_KEY ?? "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
if (!email || !password) throw new Error("Faltan TEST_EMAIL y TEST_PASSWORD");
const supabase = createClient(url, key, { auth: { persistSession: false } });
const { data: auth, error: authError } = await supabase.auth.signInWithPassword({
  email,
  password,
});
if (authError) throw authError;
console.log(
  JSON.stringify({ signedIn: true, userId: auth.user?.id, email: auth.user?.email }, null, 2),
);
for (const table of [
  "saas_sucursales",
  "sections",
  "restaurant_tables",
  "menu_categories",
  "menu_items",
  "staff",
  "payments",
]) {
  const { data, error } = await supabase.from(table).select("*").limit(50);
  console.log(
    JSON.stringify(
      {
        table,
        count: data?.length ?? 0,
        error: error ? { code: error.code, message: error.message } : null,
        sample: (data ?? []).slice(0, 3).map((r) => {
          const out = { ...r };
          for (const k of Object.keys(out))
            if (/token|secret|hash|password|pin/i.test(k)) delete out[k];
          return out;
        }),
      },
      null,
      2,
    ),
  );
}
await supabase.auth.signOut();
