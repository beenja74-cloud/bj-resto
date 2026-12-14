import { createClient } from "@supabase/supabase-js";
const c = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
  auth: { persistSession: false },
  global: { headers: { "x-pos-sucursal": "demo-qa-dos-5ce74ba1", "x-pos-device": "qa-cleanup" } },
});
const { data, error } = await c.rpc("staff_login", {
  p_pin: "710301",
  p_sucursal_slug: "demo-qa-dos-5ce74ba1",
});
if (error) throw error;
const row = Array.isArray(data) ? data[0] : data;
const pos = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
  auth: { persistSession: false },
  global: {
    headers: {
      "x-pos-token": row.token,
      "x-pos-sucursal": "demo-qa-dos-5ce74ba1",
      "x-pos-device": "qa-cleanup",
    },
  },
});
const { data: open, error: readError } = await pos
  .from("cash_sessions")
  .select("id,opening_amount")
  .eq("status", "abierta")
  .limit(1);
if (readError) throw readError;
if (open?.[0]) {
  const { error: closeError } = await pos.rpc("pos_close_cash_session", {
    p_token: row.token,
    p_session_id: open[0].id,
    p_counted_cash: open[0].opening_amount,
    p_counted_card: 0,
    p_counted_transfer: 0,
    p_notes: "Limpieza de prueba QA interrumpida",
    p_expected_cash: open[0].opening_amount,
    p_client_key: `qa-cleanup-${open[0].id}`,
  });
  if (closeError) throw closeError;
  console.log(JSON.stringify({ closed: open[0].id }));
} else console.log(JSON.stringify({ closed: null }));
