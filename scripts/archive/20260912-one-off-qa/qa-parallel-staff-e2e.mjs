import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_KEY;
if (!url || !key) throw new Error("Faltan SUPABASE_URL/SUPABASE_KEY");
const cases = [
  { name: "Ana QA Dos", pin: "700101", slug: "demo-qa-dos-5ce74ba1", expectedRole: "garzon" },
  { name: "Beto QA Dos", pin: "700102", slug: "demo-qa-dos-5ce74ba1", expectedRole: "garzon" },
  { name: "Ana QA Uno", pin: "700201", slug: "demo-qa-uno-69397d62", expectedRole: "garzon" },
  { name: "Beto QA Uno", pin: "700202", slug: "demo-qa-uno-69397d62", expectedRole: "garzon" },
];

const results = await Promise.all(
  cases.map(async (item) => {
    const client = createClient(url, key, { auth: { persistSession: false } });
    const { data, error } = await client.rpc("staff_login", {
      p_pin: item.pin,
      p_sucursal_slug: item.slug,
    });
    if (error) return { ...item, ok: false, stage: "staff_login", error: error.message };
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return { ...item, ok: false, stage: "staff_login", error: "sin fila" };
    const { data: actor, error: actorError } = await client.rpc("pos_actor", {
      p_token: row.token,
    });
    const actorRow = Array.isArray(actor) ? actor[0] : actor;
    if (actorError) return { ...item, ok: false, stage: "pos_actor", error: actorError.message };
    return {
      name: item.name,
      slug: item.slug,
      ok: row.name === item.name && row.role === item.expectedRole && actorRow?.staff_id === row.id,
      returnedName: row.name,
      returnedRole: row.role,
      actorStaffIdMatches: actorRow?.staff_id === row.id,
      returnedSlug: row.sucursal_slug ?? null,
    };
  }),
);

const crossBranch = results.every((r) => r.ok && r.returnedSlug === r.slug);
const namesUnique = new Set(results.map((r) => r.returnedName)).size === results.length;
console.log(
  JSON.stringify({ results, crossBranch, namesUnique, passed: crossBranch && namesUnique }),
);
if (!(crossBranch && namesUnique)) process.exitCode = 1;
