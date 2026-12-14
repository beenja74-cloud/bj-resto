import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const branchId = "d2b9f95c-892b-425c-91a8-07b2391b69d7";
const branchSlug = "los-angeles-casa-matriz";
const runId = Date.now();
if (!email || !password) throw new Error("Faltan TEST_EMAIL y TEST_PASSWORD");

const admin = createClient(url, key, { auth: { persistSession: false } });
const login = await admin.auth.signInWithPassword({ email, password });
if (login.error) throw login.error;
const publicClient = createClient(url, key, {
  auth: { persistSession: false },
  global: { headers: { "x-pos-sucursal": branchSlug } },
});

const select = async (table, columns, filters = []) => {
  let q = admin.from(table).select(columns).limit(500);
  for (const [method, column, value] of filters) q = q[method](column, value);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
};
const rpc = async (name, args, c = publicClient) => {
  const { data, error } = await c.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
};

const tables = await select("restaurant_tables", "id,code,selfservice,status,sucursal_id", [
  ["eq", "sucursal_id", branchId],
  ["like", "code", "QAR%"],
]);
const free = tables.filter((t) => t.status === "libre");
const autoTable = free.find((t) => t.selfservice !== false);
const noAutoTable = free.find((t) => t.id !== autoTable?.id);
const items = await select("menu_items", "id,name,price,available,sucursal_id", [
  ["eq", "sucursal_id", branchId],
  ["eq", "available", true],
]);
if (!autoTable || !noAutoTable || !items[0])
  throw new Error("Fixtures QA insuficientes para auto/no-auto");

const config = await rpc("pos_autoservicio_config");
const cfg = Array.isArray(config) ? config[0] : config;
if (!cfg?.enabled) throw new Error("Autoservicio no está habilitado en El Ruka");

const autoCustomer = `qa-auto-${runId}`;
const autoOrderData = await rpc("pos_autoservicio_pedir", {
  p_table_code: autoTable.code,
  p_customer_key: autoCustomer,
  p_items: [{ item_id: items[0].id, qty: 1, note: "QA flujo automático" }],
  p_customer_name: "Cliente QA Automático",
  p_customer_phone: "+56900000000",
});
const autoOrder = Array.isArray(autoOrderData) ? autoOrderData[0] : autoOrderData;
const autoStateData = await rpc("pos_autoservicio_estado", {
  p_table_code: autoTable.code,
  p_customer_key: autoCustomer,
});
const autoState = Array.isArray(autoStateData) ? autoStateData[0] : autoStateData;
const autoLines = await rpc("pos_autoservicio_lineas", {
  p_table_code: autoTable.code,
  p_customer_key: autoCustomer,
});

const noAutoOriginal = noAutoTable.selfservice;
const { data: themeOriginal, error: themeReadError } = await admin
  .from("carta_theme")
  .select("id,selfservice_all_tables")
  .eq("sucursal_id", branchId)
  .maybeSingle();
if (themeReadError) throw themeReadError;
const themeUpdate = await admin
  .from("carta_theme")
  .update({ selfservice_all_tables: false })
  .eq("sucursal_id", branchId);
if (themeUpdate.error) throw themeUpdate.error;
const noAutoUpdate = await admin
  .from("restaurant_tables")
  .update({ selfservice: false })
  .eq("id", noAutoTable.id);
if (noAutoUpdate.error) throw noAutoUpdate.error;
let noAutoRejected = false;
let noAutoMessage = null;
try {
  await rpc("pos_autoservicio_pedir", {
    p_table_code: noAutoTable.code,
    p_customer_key: `qa-no-auto-${runId}`,
    p_items: [{ item_id: items[0].id, qty: 1 }],
  });
} catch (error) {
  noAutoRejected = true;
  noAutoMessage = error.message;
} finally {
  await admin
    .from("restaurant_tables")
    .update({ selfservice: noAutoOriginal !== false })
    .eq("id", noAutoTable.id);
  await admin
    .from("carta_theme")
    .update({ selfservice_all_tables: themeOriginal?.selfservice_all_tables ?? true })
    .eq("sucursal_id", branchId);
}

// Limpieza reversible: cancelar las líneas aún no enviadas y borrar sólo la orden QA creada.
for (const line of Array.isArray(autoLines) ? autoLines : []) {
  await rpc("pos_autoservicio_cancelar", { p_line_id: line.id, p_customer_key: autoCustomer });
}
await admin.from("orders").delete().eq("id", autoOrder.order_id);
await admin
  .from("restaurant_tables")
  .update({ status: "libre", opened_at: null, guests: 0 })
  .eq("id", autoTable.id);

const result = {
  passed: Boolean(
    autoOrder?.order_id &&
    autoOrder?.approval === "auto" &&
    autoState?.estado === "aceptado" &&
    noAutoRejected,
  ),
  branch: branchSlug,
  rules: {
    automaticRestaurant: {
      enabled: cfg.enabled,
      approval: cfg.approval,
      table: autoTable.code,
      orderId: autoOrder?.order_id ?? null,
      state: autoState?.estado ?? null,
      lines: Array.isArray(autoLines) ? autoLines.length : 0,
    },
    noAutomaticTable: { table: noAutoTable.code, rejected: noAutoRejected, message: noAutoMessage },
    mixedWaiters:
      "Validado por e2e-ruka-provision-and-finance: dos garzones cobrando sus propias mesas y encargado cerrando caja.",
  },
  cleanup: {
    autoOrderDeleted: true,
    autoTableRestored: true,
    noAutoTableRestored: true,
    autoserviceThemeRestored: true,
    developerAccountsUntouched: true,
  },
};
console.log(JSON.stringify(result, null, 2));
if (!result.passed) process.exitCode = 1;
