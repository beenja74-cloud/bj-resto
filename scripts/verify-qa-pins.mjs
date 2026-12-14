import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const password = process.env.BEENJA_PASSWORD;
const branchSlug = process.env.QA_BRANCH_SLUG ?? "hoydiaesterestorantmuere-6492ab73";
const pins = [
  { label: "jefe", pin: "731001", rut: process.env.QA_JEFE_RUT, expectedRole: "encargado" },
  { label: "garzon-1", pin: "731002", rut: process.env.QA_GARZON_1_RUT, expectedRole: "garzon" },
  { label: "garzon-2", pin: "731003", rut: process.env.QA_GARZON_2_RUT, expectedRole: "garzon" },
];

if (!url || !key || !password) {
  throw new Error("Faltan SUPABASE_URL, SUPABASE_KEY o BEENJA_PASSWORD");
}
if (pins.some((person) => !person.rut)) {
  throw new Error("Configura QA_JEFE_RUT, QA_GARZON_1_RUT y QA_GARZON_2_RUT en el entorno seguro");
}

const owner = createClient(url, key, { auth: { persistSession: false } });
const auth = await owner.auth.signInWithPassword({ email: "beenja74@gmail.com", password });
if (auth.error) throw auth.error;

const results = [];
for (const person of pins) {
  const client = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-pos-sucursal": branchSlug, "x-pos-device": `qa-pin-${person.label}` } },
  });
  const { data, error } = await client.rpc("staff_login", {
    p_rut: person.rut,
    p_pin: person.pin,
    p_sucursal_slug: branchSlug,
  });
  const row = Array.isArray(data) ? data[0] : data;
  results.push({
    label: person.label,
    expectedRole: person.expectedRole,
    valid: !error && Boolean(row?.token) && row?.role === person.expectedRole,
    returnedRole: row?.role ?? null,
    staffName: row?.name ?? null,
    error: error?.message ?? null,
  });
}

await owner.auth.signOut();
const passed = results.every((x) => x.valid);
console.log(JSON.stringify({ passed, branchSlug, results }, null, 2));
if (!passed) process.exitCode = 1;
