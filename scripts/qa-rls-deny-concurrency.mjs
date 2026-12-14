import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

if (!url || !key || !email || !password) {
  throw new Error("Faltan TEST_SUPABASE_URL, TEST_SUPABASE_KEY, TEST_EMAIL o TEST_PASSWORD");
}
if (!/^https:\/\/[^/]+\.supabase\.co(?:\/|$)/i.test(url)) {
  throw new Error("TEST_SUPABASE_URL no parece un endpoint Supabase válido");
}
if (!process.env.ALLOW_PRODUCTION_QA && /nvbrgayfxauqbzwhynmb\.supabase\.co/i.test(url)) {
  throw new Error(
    "QA bloqueado contra el proyecto productivo; usa staging o ALLOW_PRODUCTION_QA=1 de forma explícita",
  );
}

const tables = [
  "pos_cliente_beneficios",
  "pos_cliente_beneficios_otorgados",
  "pos_cliente_descuentos",
  "saas_acceso_intentos",
  "saas_auditorias_web",
  "saas_avisos_cobro",
  "saas_clientes_privados",
  "saas_cobros",
  "saas_colaboraciones",
  "saas_demo_rate_limits",
  "saas_usuarios_privados",
  "staff_login_attempts",
];

function client(headers = {}) {
  return createClient(url, key, { auth: { persistSession: false }, global: { headers } });
}

async function probe(c, table, principal) {
  // Sólo se solicita una columna identificadora: el QA no debe volcar datos sensibles.
  const { data, error } = await c.from(table).select("id").limit(1);
  return {
    principal,
    table,
    denied: Boolean(error),
    code: error?.code ?? null,
    message: error?.message ?? null,
    rows: data?.length ?? 0,
  };
}

const anon = client();
const authClient = client();
const signed = await authClient.auth.signInWithPassword({ email, password });
if (signed.error) throw signed.error;

const rounds = Number(process.env.RLS_QA_ROUNDS ?? 20);
if (!Number.isInteger(rounds) || rounds < 1 || rounds > 100) {
  throw new Error("RLS_QA_ROUNDS debe ser un entero entre 1 y 100");
}

const observations = [];
for (let round = 1; round <= rounds; round += 1) {
  const batch = await Promise.all([
    ...tables.map((table) => probe(anon, table, "anon")),
    ...tables.map((table) => probe(authClient, table, "authenticated")),
  ]);
  observations.push(...batch.map((x) => ({ ...x, round })));
}

// PostgREST puede responder 200 con lista vacía cuando RLS bloquea todas las
// filas; eso también es denegación efectiva. Una fila visible constituye falla.
const failures = observations.filter((x) => x.rows !== 0);
const summary = tables.map((table) => {
  const rows = observations.filter((x) => x.table === table);
  return {
    table,
    observations: rows.length,
    denied: rows.filter((x) => x.rows === 0).length,
    unexpected: rows.filter((x) => x.rows !== 0).length,
    codes: [...new Set(rows.map((x) => x.code).filter(Boolean))],
  };
});

const output = {
  passed: failures.length === 0,
  rounds,
  tables: tables.length,
  concurrentRequests: rounds * tables.length * 2,
  summary,
  failures,
  note: "Sólo lectura directa de id; no se insertaron ni alteraron datos. Ejecutar contra staging salvo autorización explícita.",
};
console.log(JSON.stringify(output, null, 2));
if (failures.length) process.exitCode = 1;
