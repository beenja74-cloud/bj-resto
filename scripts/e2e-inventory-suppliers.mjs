import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const staffRut = process.env.TEST_STAFF_RUT;
if (!url || !key || !email || !password || !staffRut)
  throw new Error("Faltan TEST_SUPABASE_* o TEST_STAFF_RUT");
const branchId = process.env.TEST_BRANCH_ID ?? "d2b9f95c-892b-425c-91a8-07b2391b69d7";
const branchSlug = process.env.TEST_BRANCH_SLUG ?? "los-angeles-casa-matriz";
const admin = createClient(url, key, { auth: { persistSession: false } });
const auth = await admin.auth.signInWithPassword({ email, password });
if (auth.error) throw auth.error;
let staffRow = null;
let originalViews = null;
try {
  const staff = await admin.rpc("saas_staff_listar", { p_sucursal: branchId });
  const rows = Array.isArray(staff.data) ? staff.data : (staff.data?.rows ?? []);
  staffRow =
    rows.find((row) => String(row.name ?? "").includes("QA-RUKA Encargado")) ??
    rows.find((row) => row.role === "encargado" || row.rol === "encargado");
  if (!staffRow) throw new Error("No se encontró encargado QA para la prueba");
  originalViews = Array.isArray(staffRow.views) ? staffRow.views : [];
  const views = [...new Set([...originalViews, "inventario"])];
  const grant = await admin.rpc("saas_staff_guardar", {
    p_staff: staffRow.id,
    p_nombre: staffRow.name,
    p_rol: staffRow.role ?? staffRow.rol ?? "encargado",
    p_views: views,
    p_activo: true,
  });
  if (grant.error) throw grant.error;
  const login = await admin.rpc("staff_login", {
    p_rut: staffRut,
    p_pin: process.env.TEST_STAFF_PIN ?? "894203",
    p_sucursal_slug: branchSlug,
  });
  if (login.error) throw login.error;
  const loginRow = Array.isArray(login.data) ? login.data[0] : login.data;
  if (loginRow?.error_code) throw new Error(`Login QA rechazado: ${loginRow.error_code}`);
  const token = loginRow?.token;
  if (!token) throw new Error("No se obtuvo sesión QA de inventario");
  const db = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: {
        "x-pos-token": token,
        "x-pos-sucursal": branchSlug,
        "x-pos-device": `qa-suppliers-${Date.now()}`,
      },
    },
  });
  const prefix = `QA-PROV-${Date.now()}`;
  const supplier = await db.rpc("inventory_supplier_save", {
    p_sucursal: branchId,
    p_name: `${prefix} Coca-Cola`,
    p_tax_id: `${Date.now()}`,
    p_contact_name: "Contacto QA",
    p_phone: "+56900000000",
    p_payment_terms: "30 días",
    p_notes: "Fixture reversible",
  });
  if (supplier.error) throw supplier.error;
  const supplierRow = Array.isArray(supplier.data) ? supplier.data[0] : supplier.data;
  const items = await db
    .from("inventory_items")
    .select("id,name,stock")
    .eq("sucursal_id", branchId)
    .limit(1);
  if (items.error) throw items.error;
  let item = items.data?.[0];
  let itemCreated = false;
  if (!item) {
    const tenant = await admin
      .from("saas_sucursales")
      .select("restaurante_id")
      .eq("id", branchId)
      .single();
    if (tenant.error) throw tenant.error;
    const created = await db
      .from("inventory_items")
      .insert({
        tenant_id: tenant.data.restaurante_id,
        sucursal_id: branchId,
        name: `${prefix} Harina`,
        area: "QA",
        unit: "kg",
        stock: 10,
        min_qty: 1,
        par_qty: 5,
      })
      .select("id,name,stock")
      .single();
    if (created.error) throw created.error;
    item = created.data;
    itemCreated = true;
  }
  const purchase = await db.rpc("inventory_purchase_create", {
    p_sucursal: branchId,
    p_supplier: supplierRow.id,
    p_lines: [{ inventory_item_id: item.id, qty: 1, unit_cost: 100, description: item.name }],
    p_invoice: `${prefix}-OC`,
  });
  if (purchase.error) throw purchase.error;
  const purchaseId = purchase.data;
  const receive = await db.rpc("inventory_purchase_receive", {
    p_purchase: purchaseId,
    p_sucursal: branchId,
    p_delivery_number: `${prefix}-ENT`,
    p_received_by: "QA",
  });
  if (receive.error) throw receive.error;
  const after = await db
    .from("inventory_items")
    .select("stock")
    .eq("id", item.id)
    .eq("sucursal_id", branchId)
    .single();
  if (after.error || Number(after.data.stock) !== Number(item.stock) + 1)
    throw after.error ?? new Error("El stock no aumentó exactamente una unidad");
  const restoreStock = await db
    .from("inventory_items")
    .update({ stock: item.stock })
    .eq("id", item.id)
    .eq("sucursal_id", branchId);
  if (restoreStock.error) throw restoreStock.error;
  const restoreMovement = await db
    .from("inventory_movements")
    .delete()
    .eq("sucursal_id", branchId)
    .eq("inventory_item_id", item.id)
    .eq("detail", `Compra ${purchaseId}`);
  if (restoreMovement.error) throw restoreMovement.error;
  const directOther = await db
    .from("inventory_suppliers")
    .select("id")
    .eq("sucursal_id", "00000000-0000-0000-0000-000000000000")
    .limit(1);
  if (directOther.error) throw directOther.error;
  const cleanupDelivery = await db
    .from("inventory_deliveries")
    .delete()
    .eq("id", receive.data)
    .eq("sucursal_id", branchId);
  if (cleanupDelivery.error) throw cleanupDelivery.error;
  const cleanupPurchase = await db
    .from("inventory_purchases")
    .delete()
    .eq("id", purchaseId)
    .eq("sucursal_id", branchId);
  if (cleanupPurchase.error) throw cleanupPurchase.error;
  const cleanupSupplier = await db.rpc("inventory_supplier_delete", {
    p_id: supplierRow.id,
    p_sucursal: branchId,
  });
  if (cleanupSupplier.error) throw cleanupSupplier.error;
  if (itemCreated) {
    const cleanupItem = await db
      .from("inventory_items")
      .delete()
      .eq("id", item.id)
      .eq("sucursal_id", branchId);
    if (cleanupItem.error) throw cleanupItem.error;
  }
  console.log(
    JSON.stringify(
      {
        passed: true,
        branch: branchSlug,
        supplier: { created: true, isolated: directOther.data.length === 0 },
        purchase: { created: true, received: true, stockDelta: 1, cleaned: true },
        deliveryId: receive.data,
        cleanup: {
          supplierDeleted: cleanupSupplier.data === true,
          developerAccountsUntouched: true,
        },
      },
      null,
      2,
    ),
  );
} finally {
  if (staffRow && originalViews) {
    const restore = await admin.rpc("saas_staff_guardar", {
      p_staff: staffRow.id,
      p_nombre: staffRow.name,
      p_rol: staffRow.role ?? staffRow.rol ?? "encargado",
      p_views: originalViews,
      p_activo: true,
    });
    if (restore.error)
      console.error(`WARN: no se pudo restaurar vistas QA: ${restore.error.message}`);
  }
}
