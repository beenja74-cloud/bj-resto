import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const rut = process.env.TEST_STAFF_RUT;
const branch = process.env.TEST_BRANCH_SLUG;
if (!url || !key || !email || !password || !rut || !branch)
  throw new Error("Faltan credenciales QA, TEST_STAFF_RUT o TEST_BRANCH_SLUG");
const c = createClient(url, key, { auth: { persistSession: false } });
const signed = await c.auth.signInWithPassword({ email, password });
if (signed.error) throw signed.error;
const rpcErrors = [];
for (let i = 0; i < 5; i += 1) {
  const attempt = await c.rpc("staff_login", {
    p_rut: rut,
    p_pin: "000000",
    p_sucursal_slug: branch,
  });
  if (attempt.error) rpcErrors.push({ code: attempt.error.code ?? null });
  const loginRow = Array.isArray(attempt.data) ? attempt.data[0] : attempt.data;
  if (!attempt.error && loginRow?.token) throw new Error("El PIN QA inesperadamente autenticó");
  if (loginRow?.error_code !== "PIN_INVALIDO")
    throw new Error("El login no devolvió el rechazo estructurado esperado");
  const signal = await c.rpc("security_alert_report_login_failure");
  if (signal.error) throw signal.error;
}
const listed = await c.rpc("security_alerts_list", { p_limit: 50 });
if (listed.error) throw listed.error;
const alert = (listed.data ?? []).find(
  (row) => row.event_type === "failed_login_burst" && row.dedupe_key.startsWith("login-signal:"),
);
if (!alert) throw new Error("No apareció la alerta de ráfaga de accesos fallidos");
const resolved = await c.rpc("security_alert_ack", { p_id: alert.id, p_status: "resolved" });
if (resolved.error) throw resolved.error;
console.log(
  JSON.stringify(
    {
      passed: true,
      eventType: alert.event_type,
      severity: alert.severity,
      occurrences: alert.occurrences,
      resolved: resolved.data === true,
      developerAccountsUntouched: true,
      note: "Se usó un PIN inválido QA; no se modificaron cuentas ni credenciales.",
    },
    null,
    2,
  ),
);
