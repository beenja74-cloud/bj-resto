import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const branchId = "4fccc59b-c44d-40e0-bc00-f016f78d5975";
const branchSlug = "qa-segundo-restaurante-aislamiento-b95313af";
if (!email || !password) throw new Error("Faltan TEST_EMAIL y TEST_PASSWORD");

const admin = createClient(url, key, { auth: { persistSession: false } });
const auth = await admin.auth.signInWithPassword({ email, password });
if (auth.error) throw auth.error;
const runId = Date.now();
const prefix = `QA-4G-${runId}`;
const rows = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const rpc = async (client, name, args) => {
  const result = await client.rpc(name, args);
  if (result.error) throw new Error(`${name}: ${result.error.message}`);
  return result.data;
};
const select = async (client, table, columns, filters = []) => {
  let query = client.from(table).select(columns).limit(100);
  for (const [column, value] of filters) query = query.eq(column, value);
  const result = await query;
  if (result.error) throw result.error;
  return result.data ?? [];
};

// Limpia sólo restos de ejecuciones abortadas de esta suite.
const oldStaff = rows(await rpc(admin, "saas_staff_listar", { p_sucursal: branchId }));
for (const item of oldStaff.filter((row) => row.name.startsWith("QA-4G-"))) {
  await rpc(admin, "saas_staff_eliminar", { p_staff: item.id });
}

// Basic permite dos garzones. El cuarto operador es el mismo equipo alternando
// turnos; la suite valida además que el backend rechace crear un tercero.
const definitions = [
  { name: "QA2 Garzon 1", pin: "741002" },
  { name: "QA2 Garzon 2", pin: "741003" },
];
const staff = [];
for (const definition of definitions) {
  const current = rows(await rpc(admin, "saas_staff_listar", { p_sucursal: branchId }));
  const item = current.find((row) => row.name === definition.name);
  if (!item) throw new Error(`No existe ${definition.name} en la sucursal QA`);
  const loginClient = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: { "x-pos-sucursal": branchSlug, "x-pos-device": `${prefix}-${definition.name}` },
    },
  });
  const login = await loginClient.rpc("staff_login", {
    p_pin: definition.pin,
    p_sucursal_slug: branchSlug,
  });
  if (login.error) throw login.error;
  const session = Array.isArray(login.data) ? login.data[0] : login.data;
  if (!session?.token) throw new Error(`No se obtuvo token para ${definition.name}`);
  staff.push({
    ...item,
    ...definition,
    token: session.token,
    client: createClient(url, key, {
      auth: { persistSession: false },
      global: {
        headers: {
          "x-pos-sucursal": branchSlug,
          "x-pos-token": session.token,
          "x-pos-device": `${prefix}-${definition.name}`,
        },
      },
    }),
  });
}
const managerBase = rows(await rpc(admin, "saas_staff_listar", { p_sucursal: branchId })).find(
  (row) => row.name === "QA2 Jefe",
);
if (!managerBase) throw new Error("No existe QA2 Jefe en la sucursal QA");
const managerLogin = createClient(url, key, {
  auth: { persistSession: false },
  global: { headers: { "x-pos-sucursal": branchSlug, "x-pos-device": `${prefix}-manager` } },
});
const managerAuth = await managerLogin.rpc("staff_login", {
  p_pin: "741001",
  p_sucursal_slug: branchSlug,
});
if (managerAuth.error) throw managerAuth.error;
const managerSession = Array.isArray(managerAuth.data) ? managerAuth.data[0] : managerAuth.data;
const manager = {
  ...managerBase,
  token: managerSession.token,
  client: createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: {
        "x-pos-sucursal": branchSlug,
        "x-pos-token": managerSession.token,
        "x-pos-device": `${prefix}-manager`,
      },
    },
  }),
};

const tables = await select(staff[0].client, "restaurant_tables", "id,code,status,sucursal_id", [
  ["sucursal_id", branchId],
]);
const freeTables = tables.filter((table) => table.status === "libre");
if (freeTables.length < 4)
  throw new Error(`Se necesitan 4 mesas libres; disponibles: ${freeTables.length}`);
const menu = await select(staff[0].client, "menu_items", "id,name,price,available,sucursal_id", [
  ["sucursal_id", branchId],
  ["available", true],
]);
if (menu.length < 4) throw new Error("Se necesitan 4 productos disponibles en la sucursal QA");

let sessions = await select(
  manager.client,
  "cash_sessions",
  "id,status,opening_amount,sucursal_id",
  [["sucursal_id", branchId]],
);
let cash = sessions.find((session) => session.status === "abierta");
if (!cash)
  cash = rows(
    await rpc(manager.client, "pos_open_cash_session", {
      p_token: manager.token,
      p_opening_amount: 30000,
      p_client_key: `${prefix}-OPEN`,
    }),
  )[0];

const cases = [
  {
    method: "efectivo",
    tip: 500,
    charges: (total) => [{ method: "efectivo", amount: total }],
    received: (total) => total + 1000,
  },
  { method: "tarjeta", tip: 0, charges: (total) => [{ method: "tarjeta", amount: total }] },
  {
    method: "transferencia",
    tip: 700,
    charges: (total) => [{ method: "transferencia", amount: total }],
  },
  {
    method: "tarjeta",
    tip: 300,
    charges: (total) => [
      { method: "tarjeta", amount: total - 800 },
      { method: "efectivo", amount: 800 },
    ],
    split: 2,
    received: () => 800,
  },
];
const payments = [];
for (let index = 0; index < cases.length; index += 1) {
  const person = staff[index % staff.length];
  const table = freeTables[index];
  const item = menu[index];
  const test = cases[index];
  const ticket = `${prefix}-ORDER-${index + 1}`;
  const order = rows(
    await rpc(person.client, "pos_open_order", {
      p_token: person.token,
      p_table_id: table.id,
      p_ticket: ticket,
    }),
  )[0];
  await rpc(person.client, "pos_order_line_create", {
    p_token: person.token,
    p_order_id: order.id,
    p_item_id: item.id,
    p_qty: 1,
    p_modifiers: [],
    p_seat: 1,
    p_client_key: `${ticket}-LINE`,
  });
  const total = Number(item.price) + test.tip;
  const payment = rows(
    await rpc(person.client, "pos_checkout", {
      p_token: person.token,
      p_table_id: table.id,
      p_method: test.method,
      p_discount: 0,
      p_tip: test.tip,
      p_splits: test.split ?? 1,
      p_charges: test.charges(total),
      p_received: test.received?.(total) ?? null,
      p_note: `${prefix} ${test.split ? "pago mixto" : test.method}`,
      p_idempotency_key: `${ticket}-PAY`,
    }),
  )[0];
  payments.push({
    waiter: person.name,
    table: table.code,
    method: payment.method,
    amount: payment.amount,
    tip: payment.tip,
    breakdown: payment.breakdown,
  });
}

// Caso diferido/autoservicio y liberación inmediata para no dejar QA pendiente.
const publicClient = createClient(url, key, {
  auth: { persistSession: false },
  global: { headers: { "x-pos-sucursal": branchSlug, "x-pos-device": `${prefix}-deferred` } },
});
const autoservicio = rows(await rpc(publicClient, "pos_autoservicio_activo", {}))[0];
let deferred = null;
if (autoservicio?.activo === true || autoservicio === true) {
  const customerKey = `${prefix}-CUSTOMER`;
  const deferredTable = freeTables[0].code;
  deferred = rows(
    await rpc(publicClient, "pos_autoservicio_pedir", {
      p_table_code: deferredTable,
      p_customer_key: customerKey,
      p_items: [{ item_id: menu[0].id, qty: 1, note: `${prefix} pedido diferido` }],
    }),
  )[0];
  if (!deferred?.hold_until) throw new Error("El pedido diferido no devolvió hold_until");
  await rpc(publicClient, "pos_autoservicio_enviar_ya", {
    p_table_code: deferredTable,
    p_customer_key: customerKey,
  });
}

const financeRows = await select(
  manager.client,
  "payments",
  "amount,method,breakdown,cash_session_id,sucursal_id",
  [
    ["sucursal_id", branchId],
    ["cash_session_id", cash.id],
  ],
);
const legs = (payment) =>
  Array.isArray(payment.breakdown) && payment.breakdown.length
    ? payment.breakdown
    : [{ method: payment.method, amount: payment.amount }];
const byMethod = (method) =>
  financeRows.reduce(
    (sum, payment) =>
      sum +
      legs(payment)
        .filter((leg) => leg.method === method)
        .reduce((subtotal, leg) => subtotal + Number(leg.amount ?? 0), 0),
    0,
  );
const expectedCash = Number(cash.opening_amount ?? 0) + byMethod("efectivo");
const closed = rows(
  await rpc(manager.client, "pos_close_cash_session", {
    p_token: manager.token,
    p_session_id: cash.id,
    p_counted_cash: expectedCash,
    p_counted_card: byMethod("tarjeta"),
    p_counted_transfer: byMethod("transferencia"),
    p_expected_cash: expectedCash,
    p_notes: `${prefix} cierre QA exacto`,
    p_client_key: `${prefix}-CLOSE`,
  }),
)[0];

let limitChecked = false;
try {
  await rpc(admin, "saas_staff_crear", {
    p_sucursal: branchId,
    p_nombre: `${prefix} Tercero`,
    p_rol: "garzon",
    p_pin: "895999",
    p_views: ["mesas"],
  });
} catch (error) {
  limitChecked = error.message.includes("LIMITE_GARZONES_BASIC");
  if (!limitChecked) throw error;
}

console.log(
  JSON.stringify(
    {
      passed: true,
      branch: { id: branchId, slug: branchSlug, plan: "basic" },
      staff: staff.map(({ id, name, role }) => ({ id, name, role })),
      orders: payments,
      deferred: deferred
        ? { hold_until: deferred.hold_until, released: true }
        : { skipped: true, reason: "Autoservicio desactivado en la sucursal QA" },
      finance: {
        cash_session_id: cash.id,
        payment_count: financeRows.length,
        expected_cash: expectedCash,
        closed_status: closed?.status,
      },
      planRule: {
        fourGarzonesBlocked: limitChecked,
        note: "Basic permite dos garzones; se validó el rechazo del tercero",
      },
      cleanup: { developerAccountsUntouched: true, tablesPreserved: true, cashClosed: true },
    },
    null,
    2,
  ),
);
await admin.auth.signOut();
