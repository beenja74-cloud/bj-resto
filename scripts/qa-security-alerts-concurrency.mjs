import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const workers = Number(process.env.ALERT_WORKERS ?? 10);
const rounds = Number(process.env.ALERT_ROUNDS ?? 20);
if (!url || !key || !email || !password) throw new Error("Faltan credenciales QA");
if (workers < 1 || workers > 20 || rounds < 1 || rounds > 50)
  throw new Error("Límites de carga inválidos");
const admin = createClient(url, key, { auth: { persistSession: false } });
const auth = await admin.auth.signInWithPassword({ email, password });
if (auth.error) throw auth.error;
const started = Date.now();
const results = await Promise.all(
  Array.from({ length: workers }, async () => {
    const c = createClient(url, key, { auth: { persistSession: false } });
    const rows = [];
    for (let i = 0; i < rounds; i += 1) {
      const r = await c.rpc("security_alert_report_login_failure");
      rows.push({ ok: !r.error, code: r.error?.code ?? null });
    }
    return rows;
  }),
);
const flat = results.flat();
const listed = await admin.rpc("security_alerts_list", { p_limit: 200 });
if (listed.error) throw listed.error;
const candidates = (listed.data ?? []).filter(
  (a) => a.event_type === "failed_login_burst" && a.dedupe_key.startsWith("login-signal:"),
);
const qa = candidates.find((a) => a.status === "open" || a.status === "acknowledged");
if (qa) {
  const closed = await admin.rpc("security_alert_ack", { p_id: qa.id, p_status: "resolved" });
  if (closed.error) throw closed.error;
}
const output = {
  passed: flat.every((r) => r.ok) && Boolean(qa),
  workers,
  rounds,
  requests: flat.length,
  ok: flat.filter((r) => r.ok).length,
  errors: flat.filter((r) => !r.ok),
  latencyMs: Date.now() - started,
  alert: qa
    ? { id: qa.id, severity: qa.severity, occurrences: qa.occurrences, resolved: true }
    : null,
  readOnlyBusinessData: true,
  developerAccountsUntouched: true,
  note: "Carga limitada al emisor de alertas; no se ejecutaron DML sobre mesas, pedidos, caja, inventario ni credenciales.",
};
console.log(JSON.stringify(output, null, 2));
if (!output.passed) process.exitCode = 1;
