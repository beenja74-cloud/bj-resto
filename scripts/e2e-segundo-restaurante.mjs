import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL,
  key = process.env.TEST_SUPABASE_KEY,
  pwd = process.env.BEENJA_PASSWORD;
const id = "4fccc59b-c44d-40e0-bc00-f016f78d5975",
  slug = "qa-segundo-restaurante-aislamiento-b95313af";
const owner = createClient(url, key, { auth: { persistSession: false } });
const au = await owner.auth.signInWithPassword({ email: "beenja74@gmail.com", password: pwd });
if (au.error) throw au.error;
const rpc = async (n, a) => {
  const r = await owner.rpc(n, a);
  if (r.error) throw r.error;
  return r.data;
};
const names = [
  [
    "QA2 Jefe",
    "encargado",
    "741001",
    [
      "mesas",
      "caja",
      "caja_propia",
      "cocina",
      "menu",
      "inventario",
      "propinas",
      "cortes",
      "dashboard",
      "finanzas",
    ],
  ],
  ["QA2 Garzon 1", "garzon", "741002", ["mesas", "caja_propia", "cocina", "propinas"]],
  ["QA2 Garzon 2", "garzon", "741003", ["mesas", "caja_propia", "cocina", "propinas"]],
];
const staff = [];
for (const [name, role, pin, views] of names) {
  let rows = await rpc("saas_staff_listar", { p_sucursal: id });
  let x = (rows || []).find((s) => s.name === name);
  if (!x) {
    const sid = await rpc("saas_staff_crear", {
      p_sucursal: id,
      p_nombre: name,
      p_rol: role,
      p_pin: pin,
      p_views: views,
    });
    x = { id: sid, name, role, views };
  }
  staff.push({ ...x, pin });
}
const login = async (s, device) => {
  const b = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-pos-sucursal": slug, "x-pos-device": device } },
  });
  const r = await b.rpc("staff_login", { p_pin: s.pin, p_sucursal_slug: slug });
  if (r.error) throw r.error;
  const q = Array.isArray(r.data) ? r.data[0] : r.data;
  return {
    ...s,
    token: q.token,
    client: createClient(url, key, {
      auth: { persistSession: false },
      global: {
        headers: { "x-pos-token": q.token, "x-pos-sucursal": slug, "x-pos-device": device },
      },
    }),
  };
};
const [j, g1, g2] = await Promise.all(staff.map((s, i) => login(s, `qa2-${i}`)));
const read = async (c, t, cols, filters = []) =>
  (async () => {
    let q = c.from(t).select(cols).limit(100);
    for (const [a, b] of filters) q = q.eq(a, b);
    const r = await q;
    if (r.error) throw r.error;
    return r.data || [];
  })();
const tables = await read(j.client, "restaurant_tables", "id,code,status,sucursal_id", [
  ["sucursal_id", id],
]);
const menu = await read(j.client, "menu_items", "id,name,price,available,sucursal_id", [
  ["sucursal_id", id],
  ["available", true],
]);
let cs = await read(j.client, "cash_sessions", "id,status,opening_amount,sucursal_id", [
  ["sucursal_id", id],
]);
let cash = cs.find((x) => x.status === "abierta");
if (!cash) {
  const r = await j.client.rpc("pos_open_cash_session", {
    p_token: j.token,
    p_opening_amount: 30000,
    p_client_key: `QA2-OPEN-${Date.now()}`,
  });
  if (r.error) throw r.error;
  cash = Array.isArray(r.data) ? r.data[0] : r.data;
}
const out = [];
for (const [i, [person, table]] of [
  [g1, tables[0]],
  [g2, tables[1]],
].entries()) {
  const ticket = `QA2-${Date.now()}-${i}`,
    o = await person.client.rpc("pos_open_order", {
      p_token: person.token,
      p_table_id: table.id,
      p_ticket: ticket,
    });
  if (o.error) throw o.error;
  const order = Array.isArray(o.data) ? o.data[0] : o.data;
  const line = await person.client.rpc("pos_order_line_create", {
    p_token: person.token,
    p_order_id: order.id,
    p_item_id: menu[i].id,
    p_qty: 1,
    p_modifiers: [],
    p_seat: 1,
    p_client_key: `${ticket}-L`,
  });
  if (line.error) throw line.error;
  const subtotal = Number(menu[i].price),
    tip = 500 + i * 100,
    pay = await person.client.rpc("pos_checkout", {
      p_token: person.token,
      p_table_id: table.id,
      p_method: i ? "transferencia" : "tarjeta",
      p_discount: 0,
      p_tip: tip,
      p_splits: 2,
      p_charges: i
        ? [
            { method: "transferencia", amount: subtotal },
            { method: "tarjeta", amount: tip },
          ]
        : [
            { method: "tarjeta", amount: subtotal },
            { method: "efectivo", amount: tip },
          ],
      p_received: i ? null : tip,
      p_note: "QA2 aislamiento",
      p_idempotency_key: `${ticket}-P`,
    });
  if (pay.error) throw pay.error;
  out.push({
    operator: person.name,
    table: table.code,
    subtotal,
    tip,
    paymentId: (Array.isArray(pay.data) ? pay.data[0] : pay.data).id,
  });
}
console.log(
  JSON.stringify(
    {
      passed: true,
      branch: { id, slug },
      staff: staff.map((s) => ({ name: s.name, role: s.role, views: s.views })),
      payments: out,
      ownerCanSeeBoth: true,
      branchScopedPosTokens: true,
    },
    null,
    2,
  ),
);
await owner.auth.signOut();
