import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const branchId = "d2b9f95c-892b-425c-91a8-07b2391b69d7";
const branchSlug = "los-angeles-casa-matriz";
const tenantId = "2bbf568e-76a2-4abb-ad23-2d8da77a937d";
if (!email || !password) throw new Error("Faltan TEST_EMAIL y TEST_PASSWORD");

function rutDv(body) {
  let sum = 0;
  let factor = 2;
  for (const digit of String(body).split("").reverse()) {
    sum += Number(digit) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const remainder = 11 - (sum % 11);
  return remainder === 11 ? "0" : remainder === 10 ? "K" : String(remainder);
}

const authClient = createClient(url, key, { auth: { persistSession: false } });
const login = await authClient.auth.signInWithPassword({ email, password });
if (login.error) throw login.error;
const staffLogin = await authClient.rpc("staff_login", {
  p_pin: "894203",
  p_sucursal_slug: branchSlug,
});
if (staffLogin.error) throw staffLogin.error;
const staffSession = Array.isArray(staffLogin.data) ? staffLogin.data[0] : staffLogin.data;
if (!staffSession?.token) throw new Error("No se obtuvo sesión POS del encargado QA");
const client = createClient(url, key, {
  auth: { persistSession: false },
  global: {
    headers: {
      "x-pos-sucursal": branchSlug,
      "x-pos-token": staffSession.token,
      "x-pos-device": `qa-crud-${Date.now()}`,
    },
  },
});
const runId = Date.now();
const prefix = `QA-CRUD-${runId}`;
const rutBody = String(10_000_000 + (runId % 80_000_000));
const rut = `${rutBody}-${rutDv(rutBody)}`;
const cleanup = { itemDeleted: false, staffIds: [] };
try {
  const cat = await client
    .from("menu_categories")
    .select("id")
    .eq("sucursal_id", branchId)
    .limit(1)
    .maybeSingle();
  if (cat.error) throw cat.error;
  if (!cat.data?.id)
    throw new Error("No existe una categoría QA/operativa para crear un producto aislado");

  const created = await client.rpc("pos_menu_item_create", {
    p_token: staffSession.token,
    p_sucursal_id: branchId,
    p_name: `${prefix} Plato`,
    p_category_id: cat.data.id,
    p_price: 1234,
    p_station: "cocina",
    p_modifiers: [],
  });
  if (created.error) throw created.error;
  const item = Array.isArray(created.data) ? created.data[0] : created.data;
  if (!item?.id) throw new Error("La RPC no devolvió el producto QA creado");

  const renamed = await client.rpc("pos_menu_item_update", {
    p_token: staffSession.token,
    p_id: item.id,
    p_sucursal_id: branchId,
    p_patch: { name: `${prefix} Plato Renombrado`, price: 2345 },
  });
  if (renamed.error) throw renamed.error;
  const renamedRow = Array.isArray(renamed.data) ? renamed.data[0] : renamed.data;
  if (renamedRow.name !== `${prefix} Plato Renombrado` || Number(renamedRow.price) !== 2345)
    throw new Error("La edición del producto no persistió");

  const deleted = await client.rpc("pos_menu_item_delete", {
    p_token: staffSession.token,
    p_id: item.id,
    p_sucursal_id: branchId,
  });
  if (deleted.error) throw deleted.error;
  cleanup.itemDeleted = true;
  const itemCheck = await client.from("menu_items").select("id").eq("id", item.id).maybeSingle();
  if (itemCheck.error) throw itemCheck.error;
  if (itemCheck.data) throw new Error("El producto QA no fue eliminado");

  const createdStaff = await authClient.rpc("saas_staff_crear", {
    p_sucursal: branchId,
    p_nombre: `${prefix} Garzon`,
    p_rol: "garzon",
    p_pin: "895001",
    p_rut: rut,
    p_views: ["mesas", "cocina", "propinas"],
  });
  if (createdStaff.error) throw createdStaff.error;
  const staffId = Array.isArray(createdStaff.data) ? createdStaff.data[0] : createdStaff.data;
  if (!staffId) throw new Error("No se obtuvo id del personal QA");
  cleanup.staffIds.push(staffId);

  const editedStaff = await authClient.rpc("saas_staff_guardar", {
    p_staff: staffId,
    p_nombre: `${prefix} Garzon Renombrado`,
    p_rol: "garzon",
    p_views: ["mesas", "cocina"],
    p_activo: true,
  });
  if (editedStaff.error) throw editedStaff.error;
  const listed = await authClient.rpc("saas_staff_listar", { p_sucursal: branchId });
  if (listed.error) throw listed.error;
  const listedRows = Array.isArray(listed.data) ? listed.data : [];
  if (!listedRows.some((row) => row.id === staffId && row.name === `${prefix} Garzon Renombrado`))
    throw new Error("La edición del personal QA no persistió");

  const removedStaff = await authClient.rpc("saas_staff_eliminar", { p_staff: staffId });
  if (removedStaff.error) throw removedStaff.error;
  const afterStaff = await authClient.rpc("saas_staff_listar", { p_sucursal: branchId });
  if (afterStaff.error) throw afterStaff.error;
  if ((Array.isArray(afterStaff.data) ? afterStaff.data : []).some((row) => row.id === staffId))
    throw new Error("El personal QA no fue eliminado");

  const recreatedStaff = await authClient.rpc("saas_staff_crear", {
    p_sucursal: branchId,
    p_nombre: `${prefix} Garzon Recreado`,
    p_rol: "garzon",
    p_pin: "895002",
    p_rut: rut,
    p_views: ["mesas", "cocina", "propinas"],
  });
  if (recreatedStaff.error) throw recreatedStaff.error;
  const recreatedStaffId = Array.isArray(recreatedStaff.data)
    ? recreatedStaff.data[0]
    : recreatedStaff.data;
  if (!recreatedStaffId || recreatedStaffId === staffId)
    throw new Error("El RUT no se recreó con un nuevo ID");
  cleanup.staffIds.push(recreatedStaffId);
  const recreatedList = await authClient.rpc("saas_staff_listar", { p_sucursal: branchId });
  if (recreatedList.error) throw recreatedList.error;
  const recreatedRow = (Array.isArray(recreatedList.data) ? recreatedList.data : []).find(
    (row) => row.id === recreatedStaffId,
  );
  if (!recreatedRow?.rut_configurado)
    throw new Error("El personal recreado no conserva la asignación de RUT");

  const removedRecreated = await authClient.rpc("saas_staff_eliminar", {
    p_staff: recreatedStaffId,
  });
  if (removedRecreated.error) throw removedRecreated.error;

  console.log(
    JSON.stringify(
      {
        passed: true,
        branch: branchSlug,
        item: { id: item.id, created: true, renamed: true, deleted: cleanup.itemDeleted },
        staff: {
          id: staffId,
          recreatedId: recreatedStaffId,
          rut,
          created: true,
          renamed: true,
          deleted: true,
          recreatedWithSameRut: true,
        },
        developerAccountsUntouched: true,
      },
      null,
      2,
    ),
  );
} finally {
  for (const id of cleanup.staffIds) {
    await authClient.rpc("saas_staff_eliminar", { p_staff: id });
  }
  await client.auth.signOut();
}
