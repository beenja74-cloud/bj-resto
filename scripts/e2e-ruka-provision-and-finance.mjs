import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
if (!email || !password) throw new Error("Faltan TEST_EMAIL y TEST_PASSWORD");
const branchId = "d2b9f95c-892b-425c-91a8-07b2391b69d7";
const branchSlug = "los-angeles-casa-matriz";
const prefix = "QA-RUKA-E2E";
const runId = Date.now();
const admin = createClient(url, key, { auth: { persistSession: false } });
const auth = await admin.auth.signInWithPassword({ email, password });
if (auth.error) throw auth.error;
const rpc = async (name, args) => {
  const { data, error } = await admin.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
};
const rows = (value) => (Array.isArray(value) ? value : (value?.rows ?? value?.data ?? []));
const select = async (table, columns, filters = []) => {
  let q = admin.from(table).select(columns).limit(500);
  for (const [method, column, value] of filters) q = q[method](column, value);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
};

// Provisión idempotente de un sector y cuatro mesas QA.
let tables = await select("restaurant_tables", "id,code,status,sucursal_id", [
  ["eq", "sucursal_id", branchId],
]);
let qaTables = tables.filter((t) => t.code.startsWith(prefix));
let sectionId = null;
if (qaTables.length < 4) {
  sectionId = await rpc("pos_sector_crear", {
    p_nombre: prefix,
    p_mesas: 4,
    p_sillas: 4,
    p_prefijo: "QAR",
  });
  tables = await select("restaurant_tables", "id,code,status,sucursal_id,section_id", [
    ["eq", "sucursal_id", branchId],
  ]);
  qaTables = tables.filter((t) => t.code.startsWith("QAR"));
}
if (qaTables.length < 4) throw new Error(`Provisión de mesas incompleta: ${qaTables.length}`);
qaTables = qaTables.slice(0, 4);

// Provisión idempotente de tres perfiles QA. Nunca modifica cuentas de desarrolladores.
let staff = rows(await rpc("saas_staff_listar", { p_sucursal: branchId }));
const definitions = [
  {
    suffix: "Garzon 1",
    role: "garzon",
    pin: "894201",
    rut: process.env.QA_RUKA_GARZON_1_RUT,
    views: ["mesas", "caja_propia", "cocina", "propinas"],
  },
  {
    suffix: "Garzon 2",
    role: "garzon",
    pin: "894202",
    rut: process.env.QA_RUKA_GARZON_2_RUT,
    views: ["mesas", "caja_propia", "cocina", "propinas"],
  },
  {
    suffix: "Encargado",
    role: "encargado",
    pin: "894203",
    rut: process.env.QA_RUKA_ENCARGADO_RUT,
    views: ["mesas", "caja", "caja_propia", "cocina", "menu", "propinas"],
  },
];
if (definitions.some((person) => !person.rut)) {
  throw new Error(
    "Configura QA_RUKA_GARZON_1_RUT, QA_RUKA_GARZON_2_RUT y QA_RUKA_ENCARGADO_RUT en el entorno seguro",
  );
}
const qaStaff = [];
for (const d of definitions) {
  const name = `${prefix} ${d.suffix}`;
  let row = staff.find((s) => s.name === name);
  if (!row) {
    await rpc("saas_staff_crear", {
      p_sucursal: branchId,
      p_nombre: name,
      p_rol: d.role,
      p_pin: d.pin,
      p_rut: d.rut,
      p_views: d.views,
    });
    staff = rows(await rpc("saas_staff_listar", { p_sucursal: branchId }));
    row = (staff ?? []).find((s) => s.name === name);
  } else {
    await rpc("saas_staff_pin", { p_staff: row.id, p_pin: d.pin });
    await rpc("saas_staff_guardar", {
      p_staff: row.id,
      p_nombre: name,
      p_rol: d.role,
      p_views: d.views,
      p_activo: true,
    });
    if (!row.rut_configurado) {
      await rpc("saas_staff_rut_guardar", { p_staff: row.id, p_rut: d.rut });
    }
  }
  if (!row?.id) throw new Error(`No se pudo provisionar ${name}`);
  qaStaff.push({ ...row, ...d, name });
}

async function login(person) {
  const c = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: { "x-pos-sucursal": branchSlug, "x-pos-device": `qa-ruka-${person.suffix}` },
    },
  });
  const { data, error } = await c.rpc("staff_login", {
    p_rut: person.rut,
    p_pin: person.pin,
    p_sucursal_slug: branchSlug,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.token) throw new Error(`Login QA falló para ${person.name}`);
  return {
    ...person,
    token: row.token,
    client: createClient(url, key, {
      auth: { persistSession: false },
      global: {
        headers: {
          "x-pos-token": row.token,
          "x-pos-sucursal": branchSlug,
          "x-pos-device": `qa-ruka-${person.suffix}`,
        },
      },
    }),
  };
}
const [garzon1, garzon2, encargado] = await Promise.all(qaStaff.map(login));

// Producto real de El Ruka, siempre consultado dentro de la sucursal.
const items = await select("menu_items", "id,name,price,available,sucursal_id", [
  ["eq", "sucursal_id", branchId],
  ["eq", "available", true],
]);
if (!items[0]) throw new Error("El Ruka no tiene producto disponible");
const item = items[0];

// Caja: reutilizar la sesión abierta de El Ruka o abrir una nueva como encargado.
let sessions = await select("cash_sessions", "id,status,opening_amount,opened_at,sucursal_id", [
  ["eq", "sucursal_id", branchId],
]);
let cash = sessions.find((s) => s.status === "abierta");
if (!cash)
  cash = await rpc("pos_open_cash_session", {
    p_token: encargado.token,
    p_opening_amount: 20000,
    p_client_key: `${prefix}-OPEN-${runId}`,
  });

const results = [];
const cases = [
  {
    person: garzon1,
    table: qaTables[0],
    tip: 1000,
    method: "efectivo",
    charges: (amount) => [{ method: "efectivo", amount }],
    received: (amount) => amount + 500,
    note: "QA propina opcional asignada a Garzon 1",
  },
  {
    person: garzon2,
    table: qaTables[1],
    tip: 0,
    method: "tarjeta",
    charges: (amount) => [{ method: "tarjeta", amount }],
    received: null,
    note: "QA cliente registrado sin propina",
  },
  {
    person: encargado,
    table: qaTables[2],
    tip: 0,
    method: "transferencia",
    charges: (amount) => [{ method: "transferencia", amount }],
    received: null,
    note: "QA cliente anonimo pedido automatico",
  },
  {
    person: garzon1,
    table: qaTables[3],
    tip: 500,
    method: "efectivo",
    charges: (amount) => [
      { method: "tarjeta", amount: amount - 500 },
      { method: "efectivo", amount: 500 },
    ],
    received: () => 500,
    split: true,
    note: "QA pago segmentado y propina",
  },
];
for (const [i, test] of cases.entries()) {
  const order = await test.person.client.rpc("pos_open_order", {
    p_token: test.person.token,
    p_table_id: test.table.id,
    p_ticket: `${prefix}-${runId}-${i}`,
  });
  if (order.error) throw order.error;
  const orderRow = Array.isArray(order.data) ? order.data[0] : order.data;
  const line = await test.person.client.rpc("pos_order_line_create", {
    p_token: test.person.token,
    p_order_id: orderRow.id,
    p_item_id: item.id,
    p_qty: 1,
    p_modifiers: [],
    p_seat: 1,
    p_client_key: `${prefix}-LINE-${runId}-${i}`,
  });
  if (line.error) throw line.error;
  const subtotal = Number(item.price);
  const total = subtotal + test.tip;
  const payment = await test.person.client.rpc("pos_checkout", {
    p_token: test.person.token,
    p_table_id: test.table.id,
    p_method: test.method,
    p_discount: 0,
    p_tip: test.tip,
    p_splits: test.split ? 2 : 1,
    p_charges: test.charges(total),
    p_received: test.received?.(total) ?? null,
    p_note: test.note,
    p_idempotency_key: `${prefix}-PAY-${runId}-${i}`,
  });
  if (payment.error)
    throw new Error(
      `Caso ${i + 1} ${test.method} subtotal=${subtotal} tip=${test.tip} charges=${JSON.stringify(test.charges(total))}: ${payment.error.message}`,
    );
  const saved = Array.isArray(payment.data) ? payment.data[0] : payment.data;
  results.push({
    case: i + 1,
    table: test.table.code,
    operator: test.person.name,
    waiter: saved.waiter_name,
    method: saved.method,
    amount: saved.amount,
    tip: saved.tip,
    cash_session_id: saved.cash_session_id,
    change_given: saved.change_given,
  });
}

// Arqueo: el efectivo esperado considera fondo y cobros en efectivo de esta sesión.
const payments = await select(
  "payments",
  "amount,tip,method,breakdown,cash_session_id,sucursal_id",
  [
    ["eq", "sucursal_id", branchId],
    ["eq", "cash_session_id", cash.id],
  ],
);
const legs = (p) => (p.breakdown?.length ? p.breakdown : [{ method: p.method, amount: p.amount }]);
const byMethod = (method) =>
  payments.reduce(
    (sum, p) =>
      sum +
      legs(p)
        .filter((leg) => leg.method === method)
        .reduce((s, leg) => s + Number(leg.amount ?? 0), 0),
    0,
  );
const expectedCash = Number(cash.opening_amount ?? 0) + byMethod("efectivo");
const closed = await rpc("pos_close_cash_session", {
  p_token: encargado.token,
  p_session_id: cash.id,
  p_counted_cash: expectedCash,
  p_counted_card: byMethod("tarjeta"),
  p_counted_transfer: byMethod("transferencia"),
  p_notes: "QA arqueo exacto El Ruka",
  p_expected_cash: expectedCash,
  p_client_key: `${prefix}-CLOSE-${runId}`,
});

console.log(
  JSON.stringify(
    {
      passed: true,
      branch: { id: branchId, slug: branchSlug },
      provisioning: {
        sectionId,
        tables: qaTables.map((t) => t.code),
        staff: qaStaff.map((s) => ({ id: s.id, name: s.name, role: s.role, views: s.views })),
      },
      item: { id: item.id, name: item.name, price: item.price },
      finance: {
        cashSessionId: cash.id,
        expectedCash,
        closedStatus: closed.status,
        payments: results,
        paymentCount: payments.length,
      },
      cleanup: {
        qaOnly: true,
        developerAccountsUntouched: true,
        note: "Se conservaron mesas y personal QA para inspección; la caja quedó cerrada.",
      },
    },
    null,
    2,
  ),
);
await admin.auth.signOut();
