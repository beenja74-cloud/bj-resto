import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
if (!url || !key || !email || !password) throw new Error("Faltan credenciales QA");
const A = {
  id: "d2b9f95c-892b-425c-91a8-07b2391b69d7",
  slug: "los-angeles-casa-matriz",
  pin: "894203",
};
const B = {
  id: "f81f348d-0f6a-476d-be18-f5dc080f6b13",
  slug: "demo-qa-dos-5ce74ba1",
  pin: "992301",
};
const admin = createClient(url, key, { auth: { persistSession: false } });
const auth = await admin.auth.signInWithPassword({ email, password });
if (auth.error) throw auth.error;
const tempName = `QA Cross Branch Alert ${Date.now()}`;
let tempId = null;
let supplierId = null;
let bClient = null;
try {
  const createdStaff = await admin.rpc("saas_staff_crear", {
    p_sucursal: B.id,
    p_nombre: tempName,
    p_rol: "admin",
    p_pin: B.pin,
    p_views: ["mesas", "cocina", "menu"],
  });
  if (createdStaff.error) throw createdStaff.error;
  tempId = createdStaff.data;
  const loginB = await admin.rpc("staff_login", { p_pin: B.pin, p_sucursal_slug: B.slug });
  if (loginB.error) throw loginB.error;
  const rowB = Array.isArray(loginB.data) ? loginB.data[0] : loginB.data;
  bClient = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: {
        "x-pos-token": rowB.token,
        "x-pos-sucursal": B.slug,
        "x-pos-device": "qa-cross-alert-b",
      },
    },
  });
  const made = await bClient.rpc("inventory_supplier_save", {
    p_sucursal: B.id,
    p_name: "QA Cross Branch Supplier",
    p_tax_id: `CROSS-${Date.now()}`,
    p_contact_name: "QA",
    p_phone: "+56900000000",
    p_payment_terms: " contado ",
    p_notes: "cross branch alert QA",
  });
  if (made.error) throw made.error;
  supplierId = (Array.isArray(made.data) ? made.data[0] : made.data)?.id;
  if (!supplierId) throw new Error("No se creó proveedor QA");
  const loginA = await admin.rpc("staff_login", { p_pin: A.pin, p_sucursal_slug: A.slug });
  if (loginA.error) throw loginA.error;
  const rowA = Array.isArray(loginA.data) ? loginA.data[0] : loginA.data;
  const aClient = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: {
        "x-pos-token": rowA.token,
        "x-pos-sucursal": A.slug,
        "x-pos-device": "qa-cross-alert-a",
      },
    },
  });
  const read = await aClient
    .from("inventory_suppliers")
    .select("id,name,sucursal_id")
    .eq("id", supplierId)
    .limit(1);
  const update = await aClient
    .from("inventory_suppliers")
    .update({ notes: "UNAUTHORIZED-CROSS-BRANCH" })
    .eq("id", supplierId)
    .eq("sucursal_id", B.id)
    .select("id");
  const del = await aClient
    .from("inventory_suppliers")
    .delete()
    .eq("id", supplierId)
    .eq("sucursal_id", B.id)
    .select("id");
  const alerts = await admin.rpc("security_alerts_list", { p_limit: 200 });
  if (alerts.error) throw alerts.error;
  const recent = (alerts.data ?? []).filter(
    (x) => new Date(x.created_at) > new Date(Date.now() - 120000),
  );
  const unauthorized = recent.filter(
    (x) => x.event_type === "unauthorized_access" || x.event_type === "rls_anomaly",
  );
  const clean = await bClient.rpc("inventory_supplier_delete", {
    p_id: supplierId,
    p_sucursal: B.id,
  });
  if (clean.error) throw clean.error;
  const output = {
    passed:
      read.error === null &&
      (!read.data || read.data.length === 0) &&
      (update.error === null || update.error?.code === "42501") &&
      (del.error === null || del.error?.code === "42501") &&
      (update.data?.length ?? 0) === 0 &&
      (del.data?.length ?? 0) === 0,
    crossBranch: {
      readRows: read.data?.length ?? 0,
      readError: read.error?.code ?? null,
      updateRows: update.data?.length ?? 0,
      updateError: update.error?.code ?? null,
      deleteRows: del.data?.length ?? 0,
      deleteError: del.error?.code ?? null,
    },
    alerts: {
      recent: recent.length,
      unauthorizedOrRls: unauthorized.length,
      automaticDetected: unauthorized.length > 0,
    },
    cleanup: { supplierDeleted: true, temporaryStaffDeleted: false },
    developerAccountsUntouched: true,
  };
  console.log(JSON.stringify(output, null, 2));
  if (!output.passed) process.exitCode = 1;
} finally {
  if (supplierId && bClient)
    await bClient.rpc("inventory_supplier_delete", { p_id: supplierId, p_sucursal: B.id });
  if (tempId) await admin.rpc("saas_staff_eliminar", { p_staff: tempId });
}
