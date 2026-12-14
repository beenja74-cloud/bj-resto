import { createClient } from "@supabase/supabase-js";
import { validateQaStagingTarget } from "./qa-staging-target.mjs";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);

const url = process.env.TEST_SUPABASE_URL ?? "https://nvbrgayfxauqbzwhynmb.supabase.co";
const key = process.env.TEST_SUPABASE_KEY ?? "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
const fixture = "QA-STRESS-RESTO-SAAS-20260926-0040";
const branches = [
  {
    slug: "qa-stress-20260926-centro",
    waiterPin: "970100",
    encPin: "980001",
    itemId: "5943bf12-7029-44f4-a847-fe31aef1c34f",
    tableIds: [
      "bc0f6ff2-ccb7-4a76-bd89-bd5d157ee720",
      "fd08703b-0b3c-4ba8-bcca-645b0187d3a2",
      "4e601586-568d-42e2-87a2-702bfd7ca99f",
      "b09481f2-bb04-4b40-ac17-8e1a9342c1a9",
      "d0116051-1dd6-48b6-a7d3-32084ffde1ce",
      "9ee19b48-0799-46fd-9106-0fe9645560db",
      "c8141ca7-ee0d-4c57-bf7a-2fc380228d10",
      "4d8a0923-4c78-49eb-9c37-4ca29af8e70f",
      "00a41421-013d-4d5f-b1a7-d2739196142b",
      "d3e2aab7-67ab-4a98-bbf4-ceb0b9885ed4",
    ],
  },
  {
    slug: "qa-stress-20260926-norte",
    waiterPin: "970200",
    encPin: "980002",
    itemId: "28061dde-aa70-4f34-a042-90915b24bf39",
    tableIds: [
      "b3fb10b4-ed70-420c-ada1-8da4c13984e3",
      "e4fba3e8-6581-405e-807f-16f235c1e4f9",
      "790e25d9-5fa6-4105-925e-2bae0394d120",
      "5f08114a-002b-4f40-8056-f11089215be5",
      "4f3e935f-042c-4c2e-a98b-6083dc4ab731",
      "b9afd380-6a70-4c64-8c6d-c5cc8653200c",
      "0bd12201-44b2-473b-995c-7634335c1b0b",
      "bd3fdeab-9bf6-472e-8666-3ced71250f7e",
      "ad793a50-2160-4423-9647-1be59277b19f",
      "8dbba090-6c12-4635-953b-f4b5581289e9",
    ],
  },
  {
    slug: "qa-stress-20260926-sur",
    waiterPin: "970300",
    encPin: "980003",
    itemId: "90d30760-aea3-4925-ac75-4e5dd16a053a",
    tableIds: [
      "784bd24f-bd23-488e-b068-9160db0c9aa7",
      "9c8052ce-0e95-4778-93ac-9358df13bc58",
      "9450c0e8-15bc-43da-b21b-9fe46ff86900",
      "588b2f68-2336-416d-853d-8a13dd4c81f0",
      "5e8946f3-8706-4690-a6f3-5c629a939a84",
      "5bcfcabc-aa43-42fa-9f6c-ee9248d9cb7c",
      "2d3678fd-7bb8-4868-a5d1-9d62fb685725",
      "60baeedb-b6a0-47fb-bc8a-6e5b57ff991f",
      "ab695e2b-e322-4a11-8b4b-3f3cbd2a6a00",
      "892f1ced-855f-4d79-9a3d-f76edd88f660",
    ],
  },
];
const base = createClient(url, key, { auth: { persistSession: false } });
const now = Date.now();

const rpc = async (slug, token, fn, args) => {
  const db = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: { "x-pos-sucursal": slug, "x-pos-token": token, "x-pos-device": "qa-stress" },
    },
  });
  const started = performance.now();
  const result = await db.rpc(fn, args);
  return { ...result, ms: Math.round(performance.now() - started) };
};

const login = async (slug, pin) => {
  const db = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-pos-sucursal": slug, "x-pos-device": "qa-stress" } },
  });
  const started = performance.now();
  const result = await db.rpc("staff_login", { p_pin: pin, p_sucursal_slug: slug });
  const row = Array.isArray(result.data) ? result.data[0] : result.data;
  if (result.error || !row?.token)
    throw new Error(`${slug} login: ${result.error?.message ?? "token ausente"}`);
  return { token: row.token, ms: Math.round(performance.now() - started) };
};

const output = { fixture, started_at: new Date(now).toISOString(), concurrency: 30, branches: [] };

for (const branch of branches) {
  const waiter = await login(branch.slug, branch.waiterPin);
  const encargado = await login(branch.slug, branch.encPin);
  const tables = branch.tableIds.map((id) => ({ id }));
  const item = { id: branch.itemId };
  const opened = await rpc(branch.slug, encargado.token, "pos_open_cash_session", {
    p_token: encargado.token,
    p_opening_amount: 100000,
    p_client_key: `${fixture}-OPEN-${branch.slug}`,
  });
  if (opened.error) throw new Error(`${branch.slug} open cash: ${opened.error.message}`);
  const cash = Array.isArray(opened.data) ? opened.data[0] : opened.data;
  const started = performance.now();
  const jobs = tables.map(async (table, index) => {
    const suffix = `${branch.slug}-${index + 1}-${now}`;
    const order = await rpc(branch.slug, waiter.token, "pos_open_order", {
      p_token: waiter.token,
      p_table_id: table.id,
      p_order_id: null,
      p_ticket: `${fixture}-ORDER-${suffix}`,
    });
    if (order.error)
      return { ok: false, stage: "open_order", error: order.error.message, ms: order.ms };
    const orderRow = Array.isArray(order.data) ? order.data[0] : order.data;
    const line = await rpc(branch.slug, waiter.token, "pos_order_line_create", {
      p_token: waiter.token,
      p_order_id: orderRow.id,
      p_item_id: item.id,
      p_qty: 1,
      p_modifiers: [],
      p_seat: 1,
      p_client_key: `${fixture}-LINE-${suffix}`,
    });
    if (line.error)
      return { ok: false, stage: "line", error: line.error.message, ms: order.ms + line.ms };
    const payment = await rpc(branch.slug, waiter.token, "pos_checkout", {
      p_token: waiter.token,
      p_table_id: table.id,
      p_method: "efectivo",
      p_discount: 0,
      p_tip: 100,
      p_splits: 1,
      p_charges: [{ method: "efectivo", amount: 1100 }],
      p_received: 1100,
      p_note: fixture,
      p_idempotency_key: `${fixture}-PAY-${suffix}`,
    });
    if (payment.error)
      return {
        ok: false,
        stage: "checkout",
        error: payment.error.message,
        ms: order.ms + line.ms + payment.ms,
      };
    return {
      ok: true,
      order_id: orderRow.id,
      payment_id: (Array.isArray(payment.data) ? payment.data[0] : payment.data)?.id,
      ms: order.ms + line.ms + payment.ms,
    };
  });
  const results = await Promise.all(jobs);
  const successful = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);
  const paymentTotal = successful.length * 1100;
  const closed = await rpc(branch.slug, encargado.token, "pos_close_cash_session", {
    p_token: encargado.token,
    p_session_id: cash.id,
    p_counted_cash: 100000 + paymentTotal,
    p_counted_card: 0,
    p_counted_transfer: 0,
    p_notes: fixture,
    p_expected_cash: 100000 + paymentTotal,
    p_client_key: `${fixture}-CLOSE-${branch.slug}`,
  });
  output.branches.push({
    slug: branch.slug,
    requested: tables.length,
    successful: successful.length,
    failed,
    wall_ms: Math.round(performance.now() - started),
    p95_ms: successful.length
      ? successful.map((r) => r.ms).sort((a, b) => a - b)[
          Math.min(successful.length - 1, Math.ceil(successful.length * 0.95) - 1)
        ]
      : null,
    cash_closed:
      !closed.error &&
      (Array.isArray(closed.data) ? closed.data[0] : closed.data)?.status === "cerrada",
    cash_close_error: closed.error?.message ?? null,
  });
}

output.finished_at = new Date().toISOString();
console.log(JSON.stringify(output, null, 2));
