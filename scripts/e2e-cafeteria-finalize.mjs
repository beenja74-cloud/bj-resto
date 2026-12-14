import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const client = createClient(process.env.TEST_SUPABASE_URL, process.env.TEST_SUPABASE_KEY, {
  auth: { persistSession: false },
});
const auth = await client.auth.signInWithPassword({
  email: "beenja74@gmail.com",
  password: process.env.BEENJA_PASSWORD,
});
if (auth.error) throw auth.error;
const branchId = "67867084-586e-491e-9e2c-dfee41ea8cd1",
  branchSlug = "hoydiaesterestorantmuere-6492ab73";
const jefe = await client.rpc("staff_login", { p_pin: "731001", p_sucursal_slug: branchSlug });
if (jefe.error) throw jefe.error;
const actor = Array.isArray(jefe.data) ? jefe.data[0] : jefe.data;
const pos = createClient(process.env.TEST_SUPABASE_URL, process.env.TEST_SUPABASE_KEY, {
  auth: { persistSession: false },
  global: {
    headers: {
      "x-pos-token": actor.token,
      "x-pos-sucursal": branchSlug,
      "x-pos-device": "qa-jornada-finalize",
    },
  },
});
const sessions = await pos
  .from("cash_sessions")
  .select("id,status,opening_amount")
  .eq("sucursal_id", branchId)
  .limit(20);
if (sessions.error) throw sessions.error;
const cash = sessions.data.find((x) => x.status === "abierta");
if (!cash) throw new Error("No hay caja abierta");
const pay = await pos
  .from("payments")
  .select("amount,tip,method,breakdown,cash_session_id,waiter_id,waiter_name")
  .eq("sucursal_id", branchId)
  .eq("cash_session_id", cash.id)
  .limit(100);
if (pay.error) throw pay.error;
const legs = (p) =>
  Array.isArray(p.breakdown) && p.breakdown.length
    ? p.breakdown
    : [{ method: p.method, amount: p.amount }];
const sum = (m) =>
  pay.data.reduce(
    (a, p) =>
      a +
      legs(p)
        .filter((x) => x.method === m)
        .reduce((b, x) => b + Number(x.amount || 0), 0),
    0,
  );
const tips = pay.data.reduce((a, p) => a + Number(p.tip || 0), 0),
  half = Math.floor(tips / 2),
  other = tips - half;
const settings = await client
  .from("finance_settings")
  .update({ tip_share: 50, updated_at: new Date().toISOString() })
  .eq("id", true);
if (settings.error) throw settings.error;
const close = await pos.rpc("pos_close_cash_session", {
  p_token: actor.token,
  p_session_id: cash.id,
  p_counted_cash: Number(cash.opening_amount || 0) + sum("efectivo"),
  p_counted_card: sum("tarjeta"),
  p_counted_transfer: sum("transferencia"),
  p_expected_cash: Number(cash.opening_amount || 0) + sum("efectivo"),
  p_notes: `QA jornada cerrada. Propinas ${tips} repartidas 50/50: ${half} y ${other}.`,
  p_client_key: `QA-JORNADA-CLOSE-FINAL-${cash.id}`,
});
if (close.error) throw close.error;
console.log(
  JSON.stringify(
    {
      passed: true,
      cashSessionId: cash.id,
      payments: pay.data.map((p) => ({
        tip: p.tip,
        waiter: p.waiter_name,
        breakdown: p.breakdown,
      })),
      tipsTotal: tips,
      distribution: { garzon1: half, garzon2: other, rule: "50/50" },
      financeTipShare: 50,
      closedStatus: (Array.isArray(close.data) ? close.data[0] : close.data)?.status,
    },
    null,
    2,
  ),
);
await client.auth.signOut();
