import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL,
  key = process.env.TEST_SUPABASE_KEY,
  pwd = process.env.BEENJA_PASSWORD;
const id = "4fccc59b-c44d-40e0-bc00-f016f78d5975",
  slug = "qa-segundo-restaurante-aislamiento-b95313af";
const c = createClient(url, key, { auth: { persistSession: false } });
const a = await c.auth.signInWithPassword({ email: "beenja74@gmail.com", password: pwd });
if (a.error) throw a.error;
const l = await c.rpc("staff_login", { p_pin: "741001", p_sucursal_slug: slug });
if (l.error) throw l.error;
const q = Array.isArray(l.data) ? l.data[0] : l.data;
const p = createClient(url, key, {
  auth: { persistSession: false },
  global: {
    headers: { "x-pos-token": q.token, "x-pos-sucursal": slug, "x-pos-device": "qa2-close" },
  },
});
const s = await p
  .from("cash_sessions")
  .select("id,status,opening_amount")
  .eq("sucursal_id", id)
  .limit(20);
if (s.error) throw s.error;
const cash = s.data.find((x) => x.status === "abierta");
const ps = await p
  .from("payments")
  .select("amount,tip,method,breakdown,cash_session_id,waiter_name")
  .eq("sucursal_id", id)
  .eq("cash_session_id", cash.id)
  .limit(50);
if (ps.error) throw ps.error;
const legs = (x) =>
  Array.isArray(x.breakdown) && x.breakdown.length
    ? x.breakdown
    : [{ method: x.method, amount: x.amount }];
const sum = (m) =>
  ps.data.reduce(
    (a, x) =>
      a +
      legs(x)
        .filter((z) => z.method === m)
        .reduce((b, z) => b + Number(z.amount || 0), 0),
    0,
  );
const tips = ps.data.reduce((a, x) => a + Number(x.tip || 0), 0);
const half = Math.floor(tips / 2);
const expected = Number(cash.opening_amount) + sum("efectivo");
const close = await p.rpc("pos_close_cash_session", {
  p_token: q.token,
  p_session_id: cash.id,
  p_counted_cash: expected,
  p_counted_card: sum("tarjeta"),
  p_counted_transfer: sum("transferencia"),
  p_expected_cash: expected,
  p_notes: `QA2 cierre: propinas 50/50 ${half}/${tips - half}`,
  p_client_key: `QA2-CLOSE-${cash.id}`,
});
if (close.error) throw close.error;
console.log(
  JSON.stringify(
    {
      passed: true,
      branchId: id,
      payments: ps.data,
      tipsTotal: tips,
      distribution: { garzon1: half, garzon2: tips - half },
      closedStatus: (Array.isArray(close.data) ? close.data[0] : close.data)?.status,
    },
    null,
    2,
  ),
);
await c.auth.signOut();
