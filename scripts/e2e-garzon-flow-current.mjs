import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
if (!url || !key) throw new Error("Faltan SUPABASE_URL o SUPABASE_KEY");
const branchSlug = process.env.QA_BRANCH_SLUG ?? "hoydiaesterestorantmuere-6492ab73";
const branchId = "67867084-586e-491e-9e2c-dfee41ea8cd1";
const garzonRut = process.env.QA_GARZON_RUT;
const encargadoRut = process.env.QA_ENCARGADO_RUT;
if (!garzonRut || !encargadoRut)
  throw new Error("Configura QA_GARZON_RUT y QA_ENCARGADO_RUT en el entorno seguro");
const admin = createClient(url, key, { auth: { persistSession: false } });

async function login(rut, pin, device) {
  const c = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-pos-sucursal": branchSlug, "x-pos-device": device } },
  });
  const { data, error } = await c.rpc("staff_login", {
    p_rut: rut,
    p_pin: pin,
    p_sucursal_slug: branchSlug,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.token) throw new Error(`Login falló para ${device}`);
  return {
    row,
    client: createClient(url, key, {
      auth: { persistSession: false },
      global: {
        headers: { "x-pos-token": row.token, "x-pos-sucursal": branchSlug, "x-pos-device": device },
      },
    }),
  };
}

const garzon = await login(garzonRut, "731002", "qa-e2e-garzon-flow");
const encargado = await login(encargadoRut, "731001", "qa-e2e-encargado-flow");
const read = async (client, table, columns, filters = []) => {
  let q = client.from(table).select(columns).limit(100);
  for (const [column, value] of filters) q = q.eq(column, value);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
};

const tables = await read(
  garzon.client,
  "restaurant_tables",
  "id,code,status,sucursal_id,waiter_id",
  [["sucursal_id", branchId]],
);
const table =
  tables.find((t) => t.code.startsWith("QAR") && String(t.status).toLowerCase() === "libre") ??
  tables.find((t) => t.code.startsWith("QAR"));
if (!table) throw new Error("No hay mesa QAR disponible");
const items = await read(garzon.client, "menu_items", "id,name,price,available,sucursal_id", [
  ["sucursal_id", branchId],
  ["available", true],
]);
const item = items[0];
if (!item) throw new Error("No hay producto disponible");

const sessions = await read(
  encargado.client,
  "cash_sessions",
  "id,status,opening_amount,sucursal_id",
  [["sucursal_id", branchId]],
);
let cash = sessions.find((s) => s.status === "abierta");
if (!cash) {
  const opened = await encargado.client.rpc("pos_open_cash_session", {
    p_token: encargado.row.token,
    p_opening_amount: 20000,
    p_client_key: `QA-GARZON-OPEN-${Date.now()}`,
  });
  if (opened.error) throw opened.error;
  cash = Array.isArray(opened.data) ? opened.data[0] : opened.data;
}

const ticket = `QA-GARZON-${Date.now()}`;
const orderResult = await garzon.client.rpc("pos_open_order", {
  p_token: garzon.row.token,
  p_table_id: table.id,
  p_ticket: ticket,
});
if (orderResult.error) throw orderResult.error;
const order = Array.isArray(orderResult.data) ? orderResult.data[0] : orderResult.data;
const lineResult = await garzon.client.rpc("pos_order_line_create", {
  p_token: garzon.row.token,
  p_order_id: order.id,
  p_item_id: item.id,
  p_qty: 1,
  p_modifiers: [],
  p_seat: 1,
  p_client_key: `${ticket}-LINE`,
});
if (lineResult.error) throw lineResult.error;

const subtotal = Number(item.price);
const tip = Math.round(subtotal * 0.1);
const total = subtotal + tip;
const paymentResult = await garzon.client.rpc("pos_checkout", {
  p_token: garzon.row.token,
  p_table_id: table.id,
  p_method: "tarjeta",
  p_discount: 0,
  p_tip: tip,
  p_splits: 2,
  p_charges: [
    { method: "tarjeta", amount: subtotal },
    { method: "efectivo", amount: tip },
  ],
  p_received: tip,
  p_note: "QA E2E garzón: cobro segmentado con propina",
  p_idempotency_key: `${ticket}-PAY`,
});
if (paymentResult.error) throw new Error(`pos_checkout: ${paymentResult.error.message}`);
const payment = Array.isArray(paymentResult.data) ? paymentResult.data[0] : paymentResult.data;

console.log(
  JSON.stringify(
    {
      passed: true,
      role: {
        garzon: {
          id: garzon.row.id,
          name: garzon.row.name,
          role: garzon.row.role,
          views: garzon.row.views,
        },
        encargado: { id: encargado.row.id, name: encargado.row.name, role: encargado.row.role },
      },
      flow: {
        table: table.code,
        ticket,
        item: item.name,
        subtotal,
        tip,
        total,
        paymentId: payment?.id ?? null,
        waiterName: payment?.waiter_name ?? null,
        breakdown: payment?.breakdown ?? null,
        method: payment?.method ?? null,
      },
      cashSession: cash?.id ?? null,
    },
    null,
    2,
  ),
);
await admin.auth.signOut();
