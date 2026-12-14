import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL,
  key = process.env.TEST_SUPABASE_KEY,
  pwd = process.env.BEENJA_PASSWORD;
const aId = "67867084-586e-491e-9e2c-dfee41ea8cd1",
  aSlug = "hoydiaesterestorantmuere-6492ab73",
  bId = "4fccc59b-c44d-40e0-bc00-f016f78d5975",
  bSlug = "qa-segundo-restaurante-aislamiento-b95313af";
const auth = async (slug, device) => {
  const c = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-pos-sucursal": slug, "x-pos-device": device } },
  });
  const r = await c.auth.signInWithPassword({ email: "beenja74@gmail.com", password: pwd });
  if (r.error) throw r.error;
  return c;
};
const ownerA = await auth(aSlug, "qa-owner-a"),
  ownerB = await auth(bSlug, "qa-owner-b");
const ownA = await ownerA
  .from("payments")
  .select("id,sucursal_id")
  .eq("sucursal_id", aId)
  .limit(100);
const ownB = await ownerB
  .from("payments")
  .select("id,sucursal_id")
  .eq("sucursal_id", bId)
  .limit(100);
if (ownA.error || ownB.error) throw ownA.error || ownB.error;
const st = await ownerB.rpc("staff_login", { p_pin: "741001", p_sucursal_slug: bSlug });
if (st.error) throw st.error;
const row = Array.isArray(st.data) ? st.data[0] : st.data;
const pos = createClient(url, key, {
  auth: { persistSession: false },
  global: {
    headers: { "x-pos-token": row.token, "x-pos-sucursal": bSlug, "x-pos-device": "qa-isolation" },
  },
});
const cross = await pos.from("payments").select("id,sucursal_id").eq("sucursal_id", aId).limit(100);
const local = await pos.from("payments").select("id,sucursal_id").eq("sucursal_id", bId).limit(100);
if (cross.error || local.error) throw cross.error || local.error;
console.log(
  JSON.stringify(
    {
      passed:
        ownA.data.length >= 2 &&
        ownB.data.length >= 2 &&
        cross.data.length === 0 &&
        local.data.length >= 2,
      ownerPayments: { branchA: ownA.data.length, branchB: ownB.data.length },
      branchBTokenRead: { branchA: cross.data.length, branchB: local.data.length },
      crossDataDetected: cross.data.length > 0,
    },
    null,
    2,
  ),
);
await ownerA.auth.signOut();
await ownerB.auth.signOut();
