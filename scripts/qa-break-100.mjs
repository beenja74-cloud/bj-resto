import { createClient } from "@supabase/supabase-js";
import { validateQaStagingTarget } from "./qa-staging-target.mjs";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);

const url = process.env.TEST_SUPABASE_URL ?? "https://nvbrgayfxauqbzwhynmb.supabase.co";
const key = process.env.TEST_SUPABASE_KEY ?? "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
const fixture = "QA-BREAK-RESTO-SAAS-20260926-0104";
const configs = [
  {
    slug: "qa-break-20260926-centro",
    waiterPin: "970001",
    encPin: "980001",
    adminPin: "990001",
    itemId: "82ad3ea5-2ae0-4a62-bd62-9749cea39ca5",
    sectionId: "32ae1d65-9537-4c3e-98f9-741170d7f89f",
    count: 34,
  },
  {
    slug: "qa-break-20260926-norte",
    waiterPin: "970002",
    encPin: "980002",
    adminPin: "990002",
    itemId: "43de3812-1bcb-4da9-b6e2-c5fe6ef2d6fb",
    sectionId: "9270ca59-a14d-4695-99ef-08499f0f0b05",
    count: 33,
  },
  {
    slug: "qa-break-20260926-sur",
    waiterPin: "970003",
    encPin: "980003",
    adminPin: "990003",
    itemId: "c2bdd145-8ff2-48b4-85ef-e162d03aa4c5",
    sectionId: "2cac511c-44fe-460f-972d-0ae07b94927c",
    count: 33,
  },
];
const now = Date.now();
const makeDb = (slug, token) =>
  createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: { "x-pos-sucursal": slug, "x-pos-token": token, "x-pos-device": "qa-break-100" },
    },
  });
const rpc = async (slug, token, fn, args) => {
  const started = performance.now();
  const r = await makeDb(slug, token).rpc(fn, args);
  return { ...r, ms: Math.round(performance.now() - started) };
};
const login = async (slug, pin) => {
  const r = await makeDb(slug, "").rpc("staff_login", { p_pin: pin, p_sucursal_slug: slug });
  const row = Array.isArray(r.data) ? r.data[0] : r.data;
  if (r.error || !row?.token) throw new Error(`${slug} login: ${r.error?.message ?? "no token"}`);
  return row.token;
};
const out = { fixture, requested: 100, started_at: new Date(now).toISOString(), branches: [] };
const jobs = [];
for (const c of configs) {
  const waiter = await login(c.slug, c.waiterPin);
  const enc = await login(c.slug, c.encPin);
  const admin = await login(c.slug, c.adminPin);
  const tables = [];
  for (let i = 1; i <= c.count; i += 1) {
    const r = await rpc(c.slug, admin, "pos_mesa_crear", {
      p_codigo: `BREAK-${c.slug.slice(-6)}-${i}`,
      p_sector: c.sectionId,
      p_sillas: 4,
    });
    if (r.error) throw new Error(`${c.slug} table ${i}: ${r.error.message}`);
    tables.push(typeof r.data === "string" ? r.data : (r.data?.id ?? r.data));
  }
  const opened = await rpc(c.slug, enc, "pos_open_cash_session", {
    p_token: enc,
    p_opening_amount: 100000,
    p_client_key: `${fixture}-OPEN-${c.slug}`,
  });
  if (opened.error) throw new Error(`${c.slug} cash: ${opened.error.message}`);
  const cash = Array.isArray(opened.data) ? opened.data[0] : opened.data;
  const branchStart = performance.now();
  for (const tableId of tables) jobs.push({ c, waiter, enc, tableId, cash, branchStart });
}
const results = await Promise.all(
  jobs.map(async ({ c, waiter, tableId }) => {
    const suffix = `${c.slug}-${crypto.randomUUID()}`;
    const started = performance.now();
    const order = await rpc(c.slug, waiter, "pos_open_order", {
      p_token: waiter,
      p_table_id: tableId,
      p_order_id: null,
      p_ticket: `${fixture}-ORDER-${suffix}`,
    });
    if (order.error)
      return {
        ok: false,
        slug: c.slug,
        stage: "open_order",
        error: order.error.message,
        ms: Math.round(performance.now() - started),
      };
    const row = Array.isArray(order.data) ? order.data[0] : order.data;
    const line = await rpc(c.slug, waiter, "pos_order_line_create", {
      p_token: waiter,
      p_order_id: row.id,
      p_item_id: c.itemId,
      p_qty: 1,
      p_modifiers: [],
      p_seat: 1,
      p_client_key: `${fixture}-LINE-${suffix}`,
    });
    if (line.error)
      return {
        ok: false,
        slug: c.slug,
        stage: "line",
        error: line.error.message,
        ms: Math.round(performance.now() - started),
      };
    const payment = await rpc(c.slug, waiter, "pos_checkout", {
      p_token: waiter,
      p_table_id: tableId,
      p_method: "efectivo",
      p_discount: 0,
      p_tip: 100,
      p_splits: 1,
      p_charges: [{ method: "efectivo", amount: 1300 }],
      p_received: 1300,
      p_note: fixture,
      p_idempotency_key: `${fixture}-PAY-${suffix}`,
    });
    if (payment.error)
      return {
        ok: false,
        slug: c.slug,
        stage: "checkout",
        error: payment.error.message,
        ms: Math.round(performance.now() - started),
      };
    return { ok: true, slug: c.slug, ms: Math.round(performance.now() - started) };
  }),
);
for (const c of configs) {
  const branchResults = results.filter((r) => r.slug === c.slug);
  const ok = branchResults.filter((r) => r.ok);
  const failed = branchResults.filter((r) => !r.ok);
  const p95 = ok.length
    ? ok.map((r) => r.ms).sort((a, b) => a - b)[
        Math.min(ok.length - 1, Math.ceil(ok.length * 0.95) - 1)
      ]
    : null;
  const enc = await login(c.slug, c.encPin);
  const db = makeDb(c.slug, enc);
  const cashQ = await db
    .from("cash_sessions")
    .select("id,opening_amount")
    .eq("client_key", `${fixture}-OPEN-${c.slug}`)
    .limit(1);
  const cash = cashQ.data?.[0];
  const pQ = await db.from("payments").select("amount").eq("cash_session_id", cash?.id).limit(100);
  const total = (pQ.data ?? []).reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const close = cash
    ? await db.rpc("pos_close_cash_session", {
        p_token: enc,
        p_session_id: cash.id,
        p_counted_cash: 100000 + total,
        p_counted_card: 0,
        p_counted_transfer: 0,
        p_notes: fixture,
        p_expected_cash: 100000 + total,
        p_client_key: `${fixture}-CLOSE-${c.slug}`,
      })
    : { error: new Error("cash missing") };
  const closeRow = Array.isArray(close.data) ? close.data[0] : close.data;
  out.branches.push({
    slug: c.slug,
    requested: c.count,
    successful: ok.length,
    failed,
    p95_ms: p95,
    max_ms: ok.length ? Math.max(...ok.map((r) => r.ms)) : null,
    closed: !close.error && closeRow?.status === "cerrada",
    close_error: close.error?.message ?? null,
  });
}
out.finished_at = new Date().toISOString();
console.log(JSON.stringify(out, null, 2));
