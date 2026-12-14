import { createClient } from "@supabase/supabase-js";
const url = process.env.SUPABASE_URL,
  key = process.env.SUPABASE_KEY,
  pwd = process.env.BEENJA_PASSWORD;
const branches = [
  { id: "67867084-586e-491e-9e2c-dfee41ea8cd1", slug: "hoydiaesterestorantmuere-6492ab73" },
  {
    id: "4fccc59b-c44d-40e0-bc00-f016f78d5975",
    slug: "qa-segundo-restaurante-aislamiento-b95313af",
  },
];
const owner = createClient(url, key, { auth: { persistSession: false } });
const a = await owner.auth.signInWithPassword({ email: "beenja74@gmail.com", password: pwd });
if (a.error) throw a.error;
const rpc = async (client, name, args) => {
  const r = await client.rpc(name, args);
  return r.error
    ? { ok: false, error: r.error.message }
    : {
        ok: true,
        rows: Array.isArray(r.data) ? r.data.length : r.data == null ? 0 : 1,
        data: r.data,
      };
};
const ownerResults = [];
for (const b of branches) {
  const c = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-pos-sucursal": b.slug, "x-pos-device": "live-rpc-owner" } },
  });
  const l = await c.auth.signInWithPassword({ email: "beenja74@gmail.com", password: pwd });
  if (l.error) throw l.error;
  ownerResults.push({
    branch: b.slug,
    staffList: await rpc(c, "saas_staff_listar", { p_sucursal: b.id }),
    staffRoster: await rpc(c, "staff_roster", { p_token: null }),
    finance: await rpc(c, "finance_settings_get", { p_sucursal_id: b.id }),
  });
}
const staffResults = [];
for (const d of [
  { pin: "741001", slug: branches[1].slug, role: "jefe" },
  { pin: "741002", slug: branches[1].slug, role: "garzon" },
]) {
  const c = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-pos-sucursal": d.slug, "x-pos-device": `live-rpc-${d.role}` } },
  });
  const l = await c.rpc("staff_login", { p_pin: d.pin, p_sucursal_slug: d.slug });
  if (l.error) {
    staffResults.push({ role: d.role, login: { ok: false, error: l.error.message } });
    continue;
  }
  const s = Array.isArray(l.data) ? l.data[0] : l.data;
  const p = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: {
        "x-pos-token": s.token,
        "x-pos-sucursal": d.slug,
        "x-pos-device": `live-rpc-${d.role}`,
      },
    },
  });
  staffResults.push({
    role: d.role,
    login: { ok: true, name: s.name, role: s.role, views: s.views },
    roster: await rpc(p, "staff_roster", { p_token: s.token }),
  });
}
console.log(
  JSON.stringify(
    { ownerResults, staffResults, note: "Sólo lecturas/RPCs; no se modificaron datos." },
    null,
    2,
  ),
);
await owner.auth.signOut();
