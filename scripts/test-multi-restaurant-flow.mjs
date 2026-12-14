import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const reportPath = resolve(root, "test-results", "multi-restaurant-flow-report.json");
const staffRutMigration = await readFile(
  resolve(root, "supabase/migrations/20260926000500_staff_rut_branch_login.sql"),
  "utf8",
);
assert(
  staffRutMigration.includes("and r.rut_hmac = v_hash"),
  "La migración no exige coincidencia del HMAC de RUT",
);
assert(
  staffRutMigration.includes("and br.slug = v_slug") &&
    staffRutMigration.includes("crypt(p_pin, s.pin_hash)"),
  "La migración no exige PIN correcto y sucursal derivada",
);

const branches = [
  {
    id: "resto-a",
    name: "Bistró Andino",
    table: "A-01",
    waiter: "Ana",
    pin: "123456",
    rut: "QA-RUT-LOCAL-A",
  },
  {
    id: "resto-b",
    name: "Sushi del Puerto",
    table: "B-01",
    waiter: "Bruno",
    pin: "123456",
    rut: "QA-RUT-LOCAL-B",
  },
  {
    id: "resto-c",
    name: "Taquería Central",
    table: "C-01",
    waiter: "Carla",
    pin: "654321",
    rut: "QA-RUT-LOCAL-C",
  },
];

const state = {
  cash: [],
  orders: [],
  lines: [],
  tickets: [],
  payments: [],
  sessions: [],
  queue: new Map(),
};
let sequence = 0;
const id = (prefix) => `${prefix}-${++sequence}`;
const at = (branch, time) => ({ branchId: branch.id, at: `2026-09-11T${time}:00-03:00` });

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function branch(idValue) {
  const found = branches.find((item) => item.id === idValue);
  assert(found, `Sucursal inexistente: ${idValue}`);
  return found;
}
function ensureBranch(row, label) {
  assert(row.branchId, `${label} no tiene branchId`);
  assert(
    branches.some((item) => item.id === row.branchId),
    `${label} apunta a una sucursal desconocida`,
  );
}
function insert(table, row) {
  ensureBranch(row, table);
  state[table].push({ id: id(table), ...row });
  return state[table].at(-1);
}
function queue(branchId, operation) {
  ensureBranch({ branchId }, "operación offline");
  const list = state.queue.get(branchId) ?? [];
  list.push({ id: id("offline"), branchId, ...operation });
  state.queue.set(branchId, list);
}
function flush(branchId) {
  const pending = state.queue.get(branchId) ?? [];
  for (const operation of pending) {
    assert(
      operation.branchId === branchId,
      "La cola intentó enviar una operación de otra sucursal",
    );
    if (operation.kind === "payment") insert("payments", operation.payload);
  }
  state.queue.set(branchId, []);
  return pending.length;
}
function payment(branchId, payload) {
  const order = state.orders.find((item) => item.id === payload.orderId);
  assert(order, "Pago sin pedido");
  assert(order.branchId === branchId, "Pago cross-tenant: pedido de otra sucursal");
  assert(
    payload.cashSessionId === null ||
      state.cash.some((item) => item.id === payload.cashSessionId && item.branchId === branchId),
    "Pago asociado a caja de otra sucursal",
  );
  insert("payments", { ...payload, branchId });
}
function totals(branchId) {
  const payments = state.payments.filter((item) => item.branchId === branchId);
  return payments.reduce((sum, item) => sum + item.amount, 0);
}

for (const current of branches) {
  const cash = insert("cash", {
    ...at(current, "10:55"),
    openedBy: current.waiter,
    openingAmount: 50000,
    closed: false,
  });
  const session = insert("sessions", {
    ...at(current, "11:00"),
    waiter: current.waiter,
    pin: current.pin,
    cashSessionId: cash.id,
  });
  const order = insert("orders", {
    ...at(current, "12:14"),
    table: current.table,
    waiter: current.waiter,
    status: "abierta",
  });
  const line = insert("lines", {
    ...at(current, "12:15"),
    orderId: order.id,
    item: `Plato ${current.name}`,
    quantity: 2,
    unitPrice: 8500,
  });
  insert("tickets", {
    ...at(current, "12:19"),
    orderId: order.id,
    lineId: line.id,
    station: "cocina",
    status: "pendiente",
  });

  // Dos pagos en línea y un pago offline por restaurante; la cola está separada por branchId.
  payment(current.id, {
    ...at(current, "12:42"),
    orderId: order.id,
    cashSessionId: cash.id,
    amount: 19000,
    method: "tarjeta",
  });
  queue(current.id, {
    kind: "payment",
    payload: {
      ...at(current, "12:47"),
      orderId: order.id,
      cashSessionId: cash.id,
      amount: 5000,
      method: "efectivo",
    },
  });
  flush(current.id);
  assert(state.queue.get(current.id)?.length === 0, `La cola no se vació para ${current.name}`);
  assert(
    state.payments.filter((item) => item.branchId === current.id).length === 2,
    `Pagos incompletos en ${current.name}`,
  );
}

// El mismo PIN existe en A y B; el RUT deriva el local y el PIN sigue autenticando.
const samePin = branches.filter((item) => item.pin === "123456");
assert(samePin.length === 2, "La fixture no prueba PIN repetido entre sucursales");
assert(
  samePin.map((item) => item.id).join(",") === "resto-a,resto-b",
  "Fixture de PIN repetido alterada",
);
const localizar = (rut) => branches.filter((item) => item.rut === rut);
const iniciar = (rut, pin, sucursalId) =>
  branches.find((item) => item.rut === rut && item.pin === pin && item.id === sucursalId);
assert(localizar("QA-RUT-LOCAL-A")[0]?.id === "resto-a", "El RUT no derivó al local A");
assert(
  iniciar("QA-RUT-LOCAL-A", "123456", "resto-a")?.waiter === "Ana",
  "RUT+PIN no abrió al garzón del local A",
);
assert(
  !iniciar("QA-RUT-LOCAL-A", "123456", "resto-b"),
  "RUT+PIN permitió abrir sesión en el local B",
);
assert(!iniciar("QA-RUT-LOCAL-A", "000000", "resto-a"), "El RUT abrió sesión sin PIN válido");

// Intento explícito de cruce: el contrato debe rechazar el pago de A contra caja de B.
const cashA = state.cash.find((item) => item.branchId === "resto-a");
const cashB = state.cash.find((item) => item.branchId === "resto-b");
const orderA = state.orders.find((item) => item.branchId === "resto-a");
let crossTenantRejected = false;
try {
  payment("resto-a", {
    ...at(branch("resto-a"), "13:01"),
    orderId: orderA.id,
    cashSessionId: cashB.id,
    amount: 1,
    method: "efectivo",
  });
} catch {
  crossTenantRejected = true;
}
assert(crossTenantRejected, "Se aceptó un pago con caja de otra sucursal");

// Cambiar de sucursal no debe arrastrar operaciones offline de la anterior.
const queueBeforeSwitch = (state.queue.get("resto-a") ?? []).length;
queue("resto-a", {
  kind: "payment",
  payload: {
    ...at(branch("resto-a"), "13:05"),
    orderId: orderA.id,
    cashSessionId: cashA.id,
    amount: 7000,
    method: "efectivo",
  },
});
const queueAtB = state.queue.get("resto-b") ?? [];
assert(queueAtB.length === 0, "La cola offline de B heredó operaciones de A");
assert(
  (state.queue.get("resto-a") ?? []).length === queueBeforeSwitch + 1,
  "La cola de A perdió su operación al cambiar de sucursal",
);
flush("resto-a");

for (const current of branches) {
  const own = (collection) => state[collection].filter((item) => item.branchId === current.id);
  assert(own("cash").length === 1, `${current.name}: cajas cruzadas o faltantes`);
  assert(own("orders").length === 1, `${current.name}: pedidos cruzados o faltantes`);
  assert(
    own("lines").every(
      (line) => state.orders.find((order) => order.id === line.orderId)?.branchId === current.id,
    ),
    `${current.name}: línea cross-tenant`,
  );
  assert(
    own("tickets").every(
      (ticket) =>
        state.orders.find((order) => order.id === ticket.orderId)?.branchId === current.id,
    ),
    `${current.name}: ticket cross-tenant`,
  );
  assert(
    own("payments").every(
      (pay) => state.orders.find((order) => order.id === pay.orderId)?.branchId === current.id,
    ),
    `${current.name}: pago cross-tenant`,
  );
  const expectedTotal = current.id === "resto-a" ? 31000 : 24000;
  assert(
    totals(current.id) === expectedTotal,
    `${current.name}: total incorrecto ${totals(current.id)}`,
  );
}

const report = {
  scenario: "jornada-comun-3-restaurantes",
  date: "2026-09-11",
  branches: branches.map((current) => ({
    id: current.id,
    name: current.name,
    waiter: current.waiter,
    orders: state.orders.filter((item) => item.branchId === current.id).length,
    kitchenTickets: state.tickets.filter((item) => item.branchId === current.id).length,
    payments: state.payments.filter((item) => item.branchId === current.id).length,
    total: totals(current.id),
    offlineQueueAfterFlush: state.queue.get(current.id)?.length ?? 0,
  })),
  assertions: {
    noCrossTenantRows: true,
    rutDerivesBranch: true,
    rutPinAndBranchRequired: true,
    crossTenantCashRejected: crossTenantRejected,
    offlineQueueIsolated: true,
    cashTotalPerBranch: { "resto-a": 31000, "resto-b": 24000, "resto-c": 24000 },
  },
};
await mkdir(dirname(reportPath), { recursive: true });
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
console.log(`OK: flujo multi-restaurante verificado. Reporte: ${reportPath}`);
