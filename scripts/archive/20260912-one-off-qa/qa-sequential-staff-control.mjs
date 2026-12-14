import { createClient } from "@supabase/supabase-js";
const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
  auth: { persistSession: false },
});
const cases = [
  ["Ana QA Dos", "700101", "demo-qa-dos-5ce74ba1"],
  ["Beto QA Dos", "700102", "demo-qa-dos-5ce74ba1"],
  ["Ana QA Uno", "700201", "demo-qa-uno-69397d62"],
  ["Beto QA Uno", "700202", "demo-qa-uno-69397d62"],
];
const results = [];
for (const [expectedName, pin, slug] of cases) {
  const started = Date.now();
  const { data, error } = await client.rpc("staff_login", { p_pin: pin, p_sucursal_slug: slug });
  const row = Array.isArray(data) ? data[0] : data;
  results.push({
    expectedName,
    slug,
    ms: Date.now() - started,
    ok: !error && row?.name === expectedName && row?.sucursal_slug === slug,
    error: error?.message ?? null,
    returnedName: row?.name ?? null,
    returnedSlug: row?.sucursal_slug ?? null,
  });
}
console.log(JSON.stringify({ results, passed: results.every((r) => r.ok) }));
if (!results.every((r) => r.ok)) process.exitCode = 1;
