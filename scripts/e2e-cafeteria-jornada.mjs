import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const password = process.env.BEENJA_PASSWORD;
const branchId = "67867084-586e-491e-9e2c-dfee41ea8cd1";
const branchSlug = "hoydiaesterestorantmuere-6492ab73";
if (!url || !key || !password) throw new Error("Faltan variables requeridas");
const owner = createClient(url, key, { auth: { persistSession: false } });
const auth = await owner.auth.signInWithPassword({ email: "beenja74@gmail.com", password });
if (auth.error) throw auth.error;
const branchMeta = await owner
  .from("saas_sucursales")
  .select("id,restaurante_id")
  .eq("id", branchId)
  .limit(1);
if (branchMeta.error || !branchMeta.data?.[0]?.restaurante_id) {
  throw branchMeta.error ?? new Error("No se pudo resolver tenant_id de la sucursal QA");
}
const tenantId = branchMeta.data[0].restaurante_id;
const runId = `QA-${Date.now()}-${crypto.randomUUID()}`;
const callOwner = async (name, args) => {
  const r = await owner.rpc(name, args);
  if (r.error) throw new Error(`${name}: ${r.error.message}`);
  return r.data;
};
const viewsJefe = [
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
];
const viewsGarzon = ["mesas", "caja_propia", "cocina", "propinas"];
const staffDefs = [
  { name: "QA Jornada Jefe Sucursal", role: "encargado", pin: "731001", views: viewsJefe },
  { name: "QA Jornada Garzon 1", role: "garzon", pin: "731002", views: viewsGarzon },
  { name: "QA Jornada Garzon 2", role: "garzon", pin: "731003", views: viewsGarzon },
];
const staffRows = [];
for (const d of staffDefs) {
  const existing = await callOwner("saas_staff_listar", { p_sucursal: branchId });
  let row = (Array.isArray(existing) ? existing : []).find((x) => x.name === d.name);
  if (!row) {
    const id = await callOwner("saas_staff_crear", {
      p_sucursal: branchId,
      p_nombre: d.name,
      p_rol: d.role,
      p_pin: d.pin,
      p_views: d.views,
    });
    row = { id, name: d.name, role: d.role, views: d.views };
  } else {
    // Los empleados QA ya existentes se reutilizan. Actualizamos únicamente el
    // PIN para que la corrida sea repetible sin intentar aumentar el cupo del
    // plan ni volver a guardar roles que el plan básico podría rechazar.
    await callOwner("saas_staff_pin", { p_staff: row.id, p_pin: d.pin });
  }
  staffRows.push({ ...row, ...d });
}
async function posLogin(person, device) {
  const base = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-pos-sucursal": branchSlug, "x-pos-device": device } },
  });
  const r = await base.rpc("staff_login", { p_pin: person.pin, p_sucursal_slug: branchSlug });
  if (r.error) throw r.error;
  const row = Array.isArray(r.data) ? r.data[0] : r.data;
  if (!row?.token) throw new Error(`No hubo token POS para ${person.name}`);
  return {
    ...person,
    token: row.token,
    client: createClient(url, key, {
      auth: { persistSession: false },
      global: {
        headers: { "x-pos-token": row.token, "x-pos-sucursal": branchSlug, "x-pos-device": device },
      },
    }),
  };
}
const jefe = await posLogin(staffRows[0], "qa-jornada-jefe");
const garzon1 = await posLogin(staffRows[1], "qa-jornada-garzon-1");
const garzon2 = await posLogin(staffRows[2], "qa-jornada-garzon-2");
const clients = [];
for (let i = 1; i <= 5; i += 1) {
  const customer = await jefe.client.rpc("pos_cliente_guardar", {
    p_telefono: `+5699000${String(i).padStart(3, "0")}`,
    p_nombre: `${runId} Cliente ${i}`,
    p_email: `qa-${runId.toLowerCase().replace(/[^a-z0-9-]/g, "-")}-${i}@example.invalid`,
    p_consentimiento_fidelidad: false,
    p_consentimiento_concurso: false,
    p_consentimiento_version: "qa-lineage-v1",
  });
  if (customer.error) throw customer.error;
  const row = Array.isArray(customer.data) ? customer.data[0] : customer.data;
  clients.push(row);
}
const read = async (client, table, columns, filters = []) => {
  let q = client.from(table).select(columns).limit(100);
  for (const [c, v] of filters) q = q.eq(c, v);
  const r = await q;
  if (r.error) throw r.error;
  return r.data ?? [];
};
const tables = await read(jefe.client, "restaurant_tables", "id,code,status,sucursal_id", [
  ["sucursal_id", branchId],
]);
const free = tables.filter((t) => String(t.status).toLowerCase() === "libre");
if (free.length < 2) throw new Error("Se requieren dos mesas libres");
const menu = await read(jefe.client, "menu_items", "id,name,price,available,sucursal_id", [
  ["sucursal_id", branchId],
  ["available", true],
]);
if (menu.length < 2) throw new Error("Se requieren dos productos");
let cashRows = await read(jefe.client, "cash_sessions", "id,status,opening_amount,sucursal_id", [
  ["sucursal_id", branchId],
]);
let cash = cashRows.find((x) => x.status === "abierta");
if (!cash) {
  const r = await jefe.client.rpc("pos_open_cash_session", {
    p_token: jefe.token,
    p_opening_amount: 50000,
    p_client_key: `QA-JORNADA-OPEN-${Date.now()}`,
  });
  if (r.error) throw r.error;
  cash = Array.isArray(r.data) ? r.data[0] : r.data;
}
const cases = [
  {
    person: garzon1,
    table: free[0],
    item: menu[0],
    tip: 900,
    method: "tarjeta",
    charges: (subtotal, tip) => [
      { method: "tarjeta", amount: subtotal },
      { method: "efectivo", amount: tip },
    ],
    received: (subtotal, tip) => tip,
    note: "Pedido diferido mesa 1; propina flexible",
  },
  {
    person: garzon2,
    table: free[1],
    item: menu[1],
    tip: 1100,
    method: "transferencia",
    charges: (subtotal, tip) => [
      { method: "transferencia", amount: subtotal },
      { method: "tarjeta", amount: tip },
    ],
    received: null,
    note: "Pedido diferido mesa 2; propina flexible",
  },
];
const opened = [];
for (const [i, c] of cases.entries()) {
  const ticket = `QA-JORNADA-${Date.now()}-${i}`;
  const o = await c.person.client.rpc("pos_open_order", {
    p_token: c.person.token,
    p_table_id: c.table.id,
    p_ticket: `${runId}-${ticket}`,
  });
  if (o.error) throw o.error;
  const order = Array.isArray(o.data) ? o.data[0] : o.data;
  const l = await c.person.client.rpc("pos_order_line_create", {
    p_token: c.person.token,
    p_order_id: order.id,
    p_item_id: c.item.id,
    p_qty: i + 1,
    p_modifiers: [],
    p_seat: 1,
    p_client_key: `${runId}-${ticket}-LINE`,
  });
  if (l.error) throw l.error;
  const line = Array.isArray(l.data) ? l.data[0] : l.data;
  opened.push({
    ...c,
    ticket,
    order,
    line,
    qty: i + 1,
    subtotal: Number(line?.unit_price ?? c.item.price) * (i + 1),
  });
}

const kitchenRows = opened.map((c) => ({
  order_id: c.order.id,
  table_code: c.table.code,
  station: "cocina",
  status: "pendiente",
  priority: "normal",
  batch_id: crypto.randomUUID(),
  lines: [
    {
      itemId: c.item.id,
      name: c.item.name,
      qty: c.qty,
      seat: 1,
      priority: "normal",
      addedAt: c.line?.created_at ?? null,
      sentAt: new Date().toISOString(),
      runId,
    },
  ],
  sucursal_id: branchId,
  tenant_id: tenantId,
}));
const kitchenInsert = await garzon1.client
  .from("kitchen_tickets")
  .upsert(kitchenRows, { onConflict: "batch_id", ignoreDuplicates: true })
  .select("id,order_id,sucursal_id,tenant_id,batch_id");
if (kitchenInsert.error) throw kitchenInsert.error;
const sentLines = await garzon1.client
  .from("order_lines")
  .update({ sent: true, sent_at: new Date().toISOString() })
  .in(
    "id",
    opened.map((x) => x.line.id),
  );
if (sentLines.error) throw sentLines.error;
const payments = [];
for (const c of opened) {
  const persistedLines = await c.person.client
    .from("order_lines")
    .select("unit_price,qty,modifiers")
    .eq("order_id", c.order.id)
    .limit(100);
  if (persistedLines.error) throw persistedLines.error;
  const persistedSubtotal = (persistedLines.data ?? []).reduce(
    (sum, line) =>
      sum +
      (Number(line.unit_price) +
        (Array.isArray(line.modifiers)
          ? line.modifiers.reduce(
              (modifierSum, modifier) => modifierSum + Number(modifier.price ?? 0),
              0,
            )
          : 0)) *
        Number(line.qty),
    0,
  );
  c.subtotal = persistedSubtotal;
  const total = persistedSubtotal + c.tip;
  const p = await c.person.client.rpc("pos_checkout", {
    p_token: c.person.token,
    p_table_id: c.table.id,
    p_method: c.method,
    p_discount: 0,
    p_tip: c.tip,
    p_splits: 2,
    p_charges: c.charges(c.subtotal, c.tip),
    p_received: c.received?.(c.subtotal, c.tip) ?? null,
    p_note: `${runId} · ${c.note}`,
    p_idempotency_key: `${runId}-${c.ticket}-PAY`,
  });
  if (p.error) throw p.error;
  const row = Array.isArray(p.data) ? p.data[0] : p.data;
  payments.push({
    table: c.table.code,
    operator: c.person.name,
    subtotal: c.subtotal,
    tip: c.tip,
    total,
    method: row.method,
    breakdown: row.breakdown,
    waiterName: row.waiter_name,
    paymentId: row.id,
  });
}
const tipTotal = payments.reduce((s, p) => s + p.tip, 0);
const shareA = Math.floor(tipTotal / 2),
  shareB = tipTotal - shareA;
const allPayments = await read(
  jefe.client,
  "payments",
  "amount,tip,method,breakdown,cash_session_id,sucursal_id",
  [
    ["sucursal_id", branchId],
    ["cash_session_id", cash.id],
  ],
);
const legs = (p) =>
  Array.isArray(p.breakdown) && p.breakdown.length
    ? p.breakdown
    : [{ method: p.method, amount: p.amount }];
const sumMethod = (method) =>
  allPayments.reduce(
    (sum, p) =>
      sum +
      legs(p)
        .filter((x) => x.method === method)
        .reduce((s, x) => s + Number(x.amount || 0), 0),
    0,
  );
const expectedCash = Number(cash.opening_amount || 0) + sumMethod("efectivo");
const closed = await jefe.client.rpc("pos_close_cash_session", {
  p_token: jefe.token,
  p_session_id: cash.id,
  p_counted_cash: expectedCash,
  p_counted_card: sumMethod("tarjeta"),
  p_counted_transfer: sumMethod("transferencia"),
  p_notes: `QA jornada: reparto propinas 50/50, Garzon 1=$${shareA}, Garzon 2=$${shareB}`,
  p_expected_cash: expectedCash,
  p_client_key: `QA-JORNADA-CLOSE-${Date.now()}`,
});
if (closed.error) throw closed.error;

const assertLineage = async (table, ids, label) => {
  const result = await jefe.client
    .from(table)
    .select("id,sucursal_id,tenant_id")
    .in("id", ids)
    .limit(100);
  if (result.error) throw result.error;
  if (result.data?.length !== ids.length)
    throw new Error(`${label}: faltan filas para la trazabilidad`);
  for (const row of result.data) {
    if (row.sucursal_id !== branchId || row.tenant_id !== tenantId) {
      throw new Error(`${label}: frontera tenant/sucursal inválida para ${row.id}`);
    }
  }
  return result.data;
};

const orderIds = opened.map((x) => x.order.id);
const lineRows = await assertLineage(
  "order_lines",
  (
    await jefe.client.from("order_lines").select("id").in("order_id", orderIds).limit(100)
  ).data?.map((x) => x.id) ?? [],
  "order_lines",
);
const paymentRows = await assertLineage(
  "payments",
  payments.map((x) => x.paymentId),
  "payments",
);
await assertLineage("orders", orderIds, "orders");
for (const client of clients) {
  if (!client?.id || client.sucursal_id !== branchId || client.tenant_id !== tenantId) {
    throw new Error(
      `pos_clientes: frontera tenant/sucursal inválida para ${client?.id ?? "sin id"}`,
    );
  }
}
const ticketRows = kitchenInsert;
if (ticketRows.error) throw ticketRows.error;
for (const row of ticketRows.data ?? []) {
  if (row.sucursal_id !== branchId || row.tenant_id !== tenantId) {
    throw new Error(`kitchen_tickets: frontera tenant/sucursal inválida para ${row.id}`);
  }
}
console.log(
  JSON.stringify(
    {
      passed: true,
      branch: { id: branchId, slug: branchSlug },
      staff: staffRows.map((x) => ({ id: x.id, name: x.name, role: x.role, views: x.views })),
      orders: opened.map((x) => ({
        table: x.table.code,
        ticket: x.ticket,
        waiter: x.person.name,
        subtotal: x.subtotal,
        qty: x.qty,
        status: "pagada",
      })),
      payments,
      tipDistribution: { total: tipTotal, garzon1: shareA, garzon2: shareB, rule: "50/50" },
      cash: {
        id: cash.id,
        expectedCash,
        closeStatus: (Array.isArray(closed.data) ? closed.data[0] : closed.data)?.status,
      },
      lineage: {
        runId,
        tenantId,
        sucursalId: branchId,
        uniqueIds: {
          staff: staffRows.map((x) => x.id),
          clients: clients.map((x) => x.id),
          orders: orderIds,
          lines: lineRows.map((x) => x.id),
          payments: paymentRows.map((x) => x.id),
          kitchenTickets: (ticketRows.data ?? []).map((x) => x.id),
          cashSession: cash.id,
        },
      },
    },
    null,
    2,
  ),
);
await owner.auth.signOut();
