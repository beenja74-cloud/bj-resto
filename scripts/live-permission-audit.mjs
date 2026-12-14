import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_KEY;
const password = process.env.BEENJA_PASSWORD;
if (!url || !key || !password)
  throw new Error("Faltan SUPABASE_URL, SUPABASE_KEY o BEENJA_PASSWORD");

const branches = [
  {
    id: "67867084-586e-491e-9e2c-dfee41ea8cd1",
    slug: "hoydiaesterestorantmuere-6492ab73",
    label: "principal",
  },
  {
    id: "4fccc59b-c44d-40e0-bc00-f016f78d5975",
    slug: "qa-segundo-restaurante-aislamiento-b95313af",
    label: "secundaria",
  },
];
const owner = createClient(url, key, { auth: { persistSession: false } });
const signed = await owner.auth.signInWithPassword({ email: "beenja74@gmail.com", password });
if (signed.error) throw signed.error;

const safeRead = async (client, table, columns, branchId) => {
  const q = client.from(table).select(columns).eq("sucursal_id", branchId).limit(5);
  const r = await q;
  return r.error
    ? { ok: false, error: r.error.message, rows: 0 }
    : { ok: true, rows: (r.data ?? []).length };
};
const safeRpc = async (client, name) => {
  const r = await client.rpc(name);
  return r.error ? { ok: false, error: r.error.message } : { ok: true, value: r.data };
};
const ownerChecks = [];
for (const branch of branches) {
  const c = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: { "x-pos-sucursal": branch.slug, "x-pos-device": `live-owner-${branch.label}` },
    },
  });
  const login = await c.auth.signInWithPassword({ email: "beenja74@gmail.com", password });
  if (login.error) throw login.error;
  ownerChecks.push({
    branch: branch.label,
    context: branch.slug,
    tables: await safeRead(c, "restaurant_tables", "id,code,status", branch.id),
    orders: await safeRead(c, "orders", "id,status,ticket", branch.id),
    payments: await safeRead(c, "payments", "id,amount,tip,method", branch.id),
    financeSettings: await safeRead(c, "finance_settings", "id,sucursal_id,tip_share", branch.id),
    staff: await safeRead(c, "staff", "id,name,role,active", branch.id),
    menu: await safeRead(c, "menu_items", "id,name,price,available", branch.id),
    posCanManageCash: await safeRpc(c, "pos_can_manage_cash"),
    posCanManageCatalog: await safeRpc(c, "pos_can_manage_catalog"),
    posAuthed: await safeRpc(c, "pos_authed"),
    posHasSession: await safeRpc(c, "pos_has_session"),
  });
}
const ownerB = createClient(url, key, {
  auth: { persistSession: false },
  global: {
    headers: { "x-pos-sucursal": branches[1].slug, "x-pos-device": "live-owner-cross-check" },
  },
});
const bLogin = await ownerB.auth.signInWithPassword({ email: "beenja74@gmail.com", password });
if (bLogin.error) throw bLogin.error;
const cross = await ownerB
  .from("payments")
  .select("id,sucursal_id")
  .eq("sucursal_id", branches[0].id)
  .limit(5);

const staffChecks = [];
const staffDefs = [
  { role: "jefe", pin: "741001", branch: branches[1] },
  { role: "garzon", pin: "741002", branch: branches[1] },
];
for (const d of staffDefs) {
  const base = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-pos-sucursal": d.branch.slug, "x-pos-device": `live-${d.role}` } },
  });
  const r = await base.rpc("staff_login", { p_pin: d.pin, p_sucursal_slug: d.branch.slug });
  if (r.error) {
    staffChecks.push({ role: d.role, login: { ok: false, error: r.error.message } });
    continue;
  }
  const session = Array.isArray(r.data) ? r.data[0] : r.data;
  const tokenClient = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: {
        "x-pos-token": session.token,
        "x-pos-sucursal": d.branch.slug,
        "x-pos-device": `live-${d.role}`,
      },
    },
  });
  const own = await safeRead(tokenClient, "restaurant_tables", "id,code,status", d.branch.id);
  const foreign = await safeRead(
    tokenClient,
    "restaurant_tables",
    "id,code,status",
    branches[0].id,
  );
  const ownOrders = await safeRead(tokenClient, "orders", "id,status,ticket", d.branch.id);
  const foreignOrders = await safeRead(tokenClient, "orders", "id,status,ticket", branches[0].id);
  staffChecks.push({
    role: d.role,
    login: { ok: true, role: session.role, name: session.name, views: session.views },
    ownBranch: { tables: own, orders: ownOrders },
    foreignBranch: { tables: foreign, orders: foreignOrders },
  });
}

console.log(
  JSON.stringify(
    {
      passed:
        ownerChecks.every(
          (x) =>
            x.posCanManageCash.value === true &&
            x.posCanManageCatalog.value === true &&
            x.posAuthed.value === true,
        ) && cross.data?.length === 0,
      ownerChecks,
      ownerCrossBranchPayments: {
        rows: cross.error ? null : (cross.data ?? []).length,
        error: cross.error?.message ?? null,
      },
      staffChecks,
      note: "Lecturas y RPCs no destructivos; no se crearon pedidos, cobros, cajas ni cambios de datos.",
    },
    null,
    2,
  ),
);
await owner.auth.signOut();
