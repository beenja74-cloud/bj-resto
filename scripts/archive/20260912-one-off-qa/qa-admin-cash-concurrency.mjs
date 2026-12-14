import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_KEY;
const email = process.env.QA_ADMIN_EMAIL;
const password = process.env.QA_ADMIN_PASSWORD;
if (!url || !key || !email || !password) throw new Error("Faltan variables de prueba");

const admin = createClient(url, key, { auth: { persistSession: false } });
const { error: authError } = await admin.auth.signInWithPassword({ email, password });
if (authError) throw authError;

const people = [
  {
    id: "66ac6c45-9fe4-49ba-a607-966016cc9127",
    name: "Ana QA Dos",
    role: "garzon",
    pin: "710101",
    slug: "demo-qa-dos-5ce74ba1",
  },
  {
    id: "45ec4de7-f850-4ede-a216-63e19c945688",
    name: "Beto QA Dos",
    role: "garzon",
    pin: "710102",
    slug: "demo-qa-dos-5ce74ba1",
  },
  {
    id: "d16dc8f3-c03a-4aa3-ac04-99b79328c79b",
    name: "Ana QA Uno",
    role: "garzon",
    pin: "710201",
    slug: "demo-qa-uno-69397d62",
  },
  {
    id: "62b57a39-15db-407d-8879-7c67cb7a9ca1",
    name: "Beto QA Uno",
    role: "garzon",
    pin: "710202",
    slug: "demo-qa-uno-69397d62",
  },
  {
    id: "92685149-066a-4376-b1f6-c51fc50811e9",
    name: "Encargado QA Dos",
    role: "encargado",
    pin: "710301",
    slug: "demo-qa-dos-5ce74ba1",
  },
];

for (const person of people) {
  const { error } = await admin.rpc("admin_set_staff_pin", {
    p_staff_id: person.id,
    p_pin: person.pin,
  });
  if (error) throw new Error(`${person.name}: ${error.message}`);
}

async function login(person) {
  const client = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await client.rpc("staff_login", {
    p_pin: person.pin,
    p_sucursal_slug: person.slug,
  });
  if (error) throw new Error(`${person.name} login: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.name !== person.name || row.sucursal_slug !== person.slug)
    throw new Error(`${person.name}: sesión cruzada`);
  const posClient = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: {
        "x-pos-token": row.token,
        "x-pos-sucursal": person.slug,
        "x-pos-device": `qa-stress-${person.slug}`,
      },
    },
  });
  return { ...person, client: posClient, token: row.token, staffId: row.id };
}

const logged = await Promise.all(people.map(login));
const encargado = logged[4];

// Caja: apertura idempotente, movimiento idempotente, diferencia sin nota rechazada,
// cierre con nota, y repetición del cierre con la misma clave.
const cashKey = `qa-cash-${Date.now()}`;
const { data: cashActor, error: cashActorError } = await encargado.client.rpc("pos_actor", {
  p_token: encargado.token,
});
if (cashActorError || !cashActor?.[0])
  throw new Error(`Actor caja inválido: ${cashActorError?.message ?? "sin actor"}`);
const { data: opened, error: openError } = await encargado.client.rpc("pos_open_cash_session", {
  p_token: encargado.token,
  p_opening_amount: 20000,
  p_client_key: cashKey,
});
if (openError)
  throw new Error(`Apertura caja: ${openError.message}; actor=${JSON.stringify(cashActor[0])}`);
const { data: openedAgain, error: openAgainError } = await encargado.client.rpc(
  "pos_open_cash_session",
  {
    p_token: encargado.token,
    p_opening_amount: 99999,
    p_client_key: cashKey,
  },
);
if (openAgainError || openedAgain?.id !== opened.id) throw new Error("Apertura no idempotente");
const { data: movement, error: movementError } = await encargado.client.rpc("pos_cash_movement", {
  p_token: encargado.token,
  p_session_id: opened.id,
  p_kind: "ingreso",
  p_amount: 5000,
  p_reason: "QA concurrencia",
  p_client_key: `${cashKey}-movement`,
});
if (movementError) throw new Error(`Movimiento caja: ${movementError.message}`);
const { data: movementAgain, error: movementAgainError } = await encargado.client.rpc(
  "pos_cash_movement",
  {
    p_token: encargado.token,
    p_session_id: opened.id,
    p_kind: "ingreso",
    p_amount: 99999,
    p_reason: "debe ser idempotente",
    p_client_key: `${cashKey}-movement`,
  },
);
if (movementAgainError || movementAgain?.id !== movement.id)
  throw new Error("Movimiento no idempotente");
const { error: missingNoteError } = await encargado.client.rpc("pos_close_cash_session", {
  p_token: encargado.token,
  p_session_id: opened.id,
  p_counted_cash: 24900,
  p_counted_card: 0,
  p_counted_transfer: 0,
  p_notes: "",
  p_expected_cash: 25000,
  p_client_key: `${cashKey}-bad-close`,
});
if (!missingNoteError) throw new Error("El cierre con diferencia sin nota fue aceptado");
const { data: closed, error: closeError } = await encargado.client.rpc("pos_close_cash_session", {
  p_token: encargado.token,
  p_session_id: opened.id,
  p_counted_cash: 24900,
  p_counted_card: 0,
  p_counted_transfer: 0,
  p_notes: "Diferencia QA de 100 pesos",
  p_expected_cash: 25000,
  p_client_key: `${cashKey}-close`,
});
if (closeError || closed?.status !== "cerrada")
  throw new Error(`Cierre caja: ${closeError?.message ?? "estado inválido"}`);
const { data: closedAgain, error: closeAgainError } = await encargado.client.rpc(
  "pos_close_cash_session",
  {
    p_token: encargado.token,
    p_session_id: opened.id,
    p_counted_cash: 1,
    p_counted_card: 1,
    p_counted_transfer: 1,
    p_notes: "repetición",
    p_expected_cash: 1,
    p_client_key: `${cashKey}-close`,
  },
);
if (closeAgainError || closedAgain?.id !== closed.id) throw new Error("Cierre no idempotente");

// Estrés: dos garzones compiten por cada una de cuatro mesas (8 aperturas simultáneas),
// luego agregan líneas concurrentes al pedido ganador de cada mesa.
const tables = [
  {
    id: "c3401dda-92f0-4e20-9c68-5f5df4fd7d8d",
    slug: "demo-qa-dos-5ce74ba1",
    item: "03831165-eccb-4086-8010-406288457e10",
  },
  {
    id: "1378d5ed-4b18-411b-8028-be5738833d96",
    slug: "demo-qa-dos-5ce74ba1",
    item: "03831165-eccb-4086-8010-406288457e10",
  },
  {
    id: "3e23b86d-d1b7-430d-ae50-b2acad25bce1",
    slug: "demo-qa-uno-69397d62",
    item: "0cc098ce-5487-48a2-96b1-38b6758f2a76",
  },
  {
    id: "0852c67e-3907-49e7-81c6-1874f30d3060",
    slug: "demo-qa-uno-69397d62",
    item: "0cc098ce-5487-48a2-96b1-38b6758f2a76",
  },
];
// Se corrige el ID de la cuarta mesa/producto con datos de fixture conocidos en la ronda previa.
tables[2].id = "3e23b86d-d1b7-430d-ae50-b2acad25bce1";
tables[3].id = "0852c67e-3907-49e7-81c6-1874f30d3060";
tables[3].item = tables[2].item;
const garzones = logged.slice(0, 4);
const attempts = tables.flatMap((table, index) =>
  [0, 1].map((offset) => {
    const branchGarzones =
      table.slug === "demo-qa-dos-5ce74ba1" ? garzones.slice(0, 2) : garzones.slice(2, 4);
    const person = branchGarzones[(index + offset) % branchGarzones.length];
    return { table, person, ticket: `QA-STRESS-${Date.now()}-${index}-${offset}` };
  }),
);
const openedOrders = await Promise.all(
  attempts.map(async ({ table, person, ticket }) => {
    const { data, error } = await person.client.rpc("pos_open_order", {
      p_token: person.token,
      p_table_id: table.id,
      p_ticket: ticket,
    });
    if (error)
      throw new Error(
        `Apertura pedido ${person.name} mesa=${table.id} sucursal=${table.slug}: ${error.message}`,
      );
    return { table, person, order: data };
  }),
);
const byTable = new Map();
for (const result of openedOrders) {
  const list = byTable.get(result.table.id) ?? [];
  list.push(result);
  byTable.set(result.table.id, list);
}
if (
  ![...byTable.values()].every(
    (list) => list.length === 2 && new Set(list.map((x) => x.order.id)).size === 1,
  )
)
  throw new Error("La carrera creó pedidos duplicados");
const lineResults = await Promise.all(
  openedOrders.map(async ({ table, person, order }, index) => {
    const { data, error } = await person.client.rpc("pos_order_line_create", {
      p_token: person.token,
      p_order_id: order.id,
      p_item_id: table.item,
      p_qty: 1,
      p_modifiers: [],
      p_seat: index + 1,
      p_client_key: `QA-STRESS-LINE-${Date.now()}-${index}`,
    });
    if (error) throw new Error(`Línea ${person.name}: ${error.message}`);
    return data;
  }),
);
const uniqueOrders = [...new Set(openedOrders.map((x) => x.order.id))];
const report = {
  cash: {
    opened: true,
    openingIdempotent: true,
    movementIdempotent: true,
    differenceRequiresNote: true,
    closed: true,
    closeIdempotent: true,
    sessionId: opened.id,
  },
  stress: {
    garzones: garzones.map((x) => x.name),
    tables: tables.length,
    openAttempts: openedOrders.length,
    uniqueOrders: uniqueOrders.length,
    lineAttempts: lineResults.length,
    duplicateOrders: openedOrders.length - uniqueOrders.length,
    passed: uniqueOrders.length === tables.length,
  },
  cleanup: { orderIds: uniqueOrders, tableIds: tables.map((x) => x.id) },
};
console.log(JSON.stringify(report));
