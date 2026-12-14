import { createClient } from "@supabase/supabase-js";
const u = process.env.SUPABASE_URL,
  k = process.env.SUPABASE_KEY;
const groups = [
  {
    slug: "demo-qa-dos-5ce74ba1",
    pin: "710101",
    device: "qa-cleanup-dos",
    ids: ["c3401dda-92f0-4e20-9c68-5f5df4fd7d8d", "1378d5ed-4b18-411b-8028-be5738833d96"],
  },
  {
    slug: "demo-qa-uno-69397d62",
    pin: "710201",
    device: "qa-cleanup-uno",
    ids: ["3e23b86d-d1b7-430d-ae50-b2acad25bce1", "0852c67e-3907-49e7-81c6-1874f30d3060"],
  },
];
const out = [];
for (const g of groups) {
  const base = createClient(u, k, { auth: { persistSession: false } });
  const { data, error } = await base.rpc("staff_login", { p_pin: g.pin, p_sucursal_slug: g.slug });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  const c = createClient(u, k, {
    auth: { persistSession: false },
    global: {
      headers: { "x-pos-token": row.token, "x-pos-sucursal": g.slug, "x-pos-device": g.device },
    },
  });
  const { data: rows, error: updateError } = await c
    .from("restaurant_tables")
    .update({ status: "libre", waiter_id: null, opened_at: null, guests: 0 })
    .in("id", g.ids)
    .select("id,status");
  if (updateError) throw updateError;
  out.push(...rows);
}
console.log(JSON.stringify(out));
