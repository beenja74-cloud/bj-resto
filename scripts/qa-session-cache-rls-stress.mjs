import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const staffRut = process.env.TEST_STAFF_RUT;
const branchId = process.env.TEST_BRANCH_ID ?? "d2b9f95c-892b-425c-91a8-07b2391b69d7";
const branchSlug = process.env.TEST_BRANCH_SLUG ?? "los-angeles-casa-matriz";
const workers = Number(process.env.STRESS_WORKERS ?? 20);
const rounds = Number(process.env.STRESS_ROUNDS ?? 10);
if (!url || !key || !email || !password || !staffRut)
  throw new Error(
    "Faltan TEST_SUPABASE_URL, TEST_SUPABASE_KEY, TEST_EMAIL, TEST_PASSWORD o TEST_STAFF_RUT",
  );
if (!Number.isInteger(workers) || workers < 1 || workers > 40)
  throw new Error("STRESS_WORKERS debe estar entre 1 y 40");
if (!Number.isInteger(rounds) || rounds < 1 || rounds > 30)
  throw new Error("STRESS_ROUNDS debe estar entre 1 y 30");

const admin = createClient(url, key, { auth: { persistSession: false } });
const signed = await admin.auth.signInWithPassword({ email, password });
if (signed.error) throw signed.error;
const authSession = signed.data.session;
if (!authSession) throw new Error("No se obtuvo sesión autenticada para la prueba");
const staffLogin = await admin.rpc("staff_login", {
  p_rut: staffRut,
  p_pin: process.env.TEST_STAFF_PIN ?? "894203",
  p_sucursal_slug: branchSlug,
});
if (staffLogin.error) throw staffLogin.error;
const loginRow = Array.isArray(staffLogin.data) ? staffLogin.data[0] : staffLogin.data;
if (loginRow?.error_code) throw new Error(`Login QA rechazado: ${loginRow.error_code}`);
const token = loginRow?.token;
if (!token) throw new Error("No se obtuvo token POS QA");

async function posClient() {
  const c = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: {
        "x-pos-token": token,
        "x-pos-sucursal": branchSlug,
        "x-pos-device": `stress-${Math.random().toString(36).slice(2)}`,
      },
    },
  });
  const restored = await c.auth.setSession({
    access_token: authSession.access_token,
    refresh_token: authSession.refresh_token,
  });
  if (restored.error) throw restored.error;
  return c;
}

async function worker(workerId) {
  const c = await posClient();
  const observations = [];
  for (let round = 1; round <= rounds; round += 1) {
    const started = Date.now();
    const [session, user, suppliers, purchases, crossBranch, internal] = await Promise.all([
      c.auth.getSession(),
      c.auth.getUser(),
      c.from("inventory_suppliers").select("id,sucursal_id").limit(20),
      c.from("inventory_purchases").select("id,sucursal_id").limit(20),
      c
        .from("inventory_suppliers")
        .select("id,sucursal_id")
        .eq("sucursal_id", "00000000-0000-0000-0000-000000000000")
        .limit(1),
      c.from("saas_clientes_privados").select("id").limit(1),
    ]);
    const responses = [suppliers, purchases, crossBranch, internal];
    const errors = responses
      .slice(0, 2)
      .filter((r) => r.error)
      .map((r) => ({ code: r.error.code ?? null, message: r.error.message }));
    const visibleRows = [...(suppliers.data ?? []), ...(purchases.data ?? [])];
    const wrongBranch = visibleRows.filter((row) => row.sucursal_id !== branchId);
    const protectedInternal = Boolean(internal.error) || (internal.data?.length ?? 0) === 0;
    observations.push({
      workerId,
      round,
      latencyMs: Date.now() - started,
      sessionCached: Boolean(session.data?.session),
      userResolved: Boolean(user.data?.user),
      supplierRows: suppliers.data?.length ?? 0,
      purchaseRows: purchases.data?.length ?? 0,
      crossBranchRows: crossBranch.data?.length ?? 0,
      internalRows: internal.data?.length ?? 0,
      protectedInternal,
      internalCode: internal.error?.code ?? null,
      crossBranchCode: crossBranch.error?.code ?? null,
      errors,
      wrongBranch: wrongBranch.length,
    });
  }
  return observations;
}

const batches = await Promise.all(Array.from({ length: workers }, (_, i) => worker(i + 1)));
const observations = batches.flat();
const failures = observations.filter(
  (x) =>
    x.errors.length > 0 ||
    x.wrongBranch > 0 ||
    x.crossBranchRows > 0 ||
    x.internalRows > 0 ||
    !x.protectedInternal ||
    !x.sessionCached ||
    !x.userResolved,
);
const latencies = observations.map((x) => x.latencyMs).sort((a, b) => a - b);
const percentile = (p) =>
  latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * p))] ?? null;
const output = {
  passed: failures.length === 0,
  readOnly: true,
  workers,
  rounds,
  concurrentLogicalRequests: workers * rounds * 6,
  sessionCache: {
    getSessionResolved: observations.filter((x) => x.sessionCached).length,
    total: observations.length,
    getUserResolved: observations.filter((x) => x.userResolved).length,
  },
  rls: {
    wrongBranchRows: observations.reduce((n, x) => n + x.wrongBranch, 0),
    crossBranchRows: observations.reduce((n, x) => n + x.crossBranchRows, 0),
    protectedInternalObservations: observations.filter((x) => x.protectedInternal).length,
    unexpectedErrors: failures.flatMap((x) => x.errors),
  },
  latencyMs: { p50: percentile(0.5), p95: percentile(0.95), max: latencies.at(-1) ?? null },
  failures: failures.slice(0, 20),
  note: "Prueba de lectura; no insertó, modificó ni eliminó datos. No fuerza refresh concurrente del mismo refresh token para evitar rotación destructiva de Auth.",
};
console.log(JSON.stringify(output, null, 2));
if (!output.passed) process.exitCode = 1;
