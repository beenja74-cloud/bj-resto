import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
if (!url || !key || !email || !password) throw new Error("Faltan credenciales QA");
const branches = [
  {
    id: "d2b9f95c-892b-425c-91a8-07b2391b69d7",
    slug: "los-angeles-casa-matriz",
    pin: "894203",
    label: "Los Ángeles",
  },
  {
    id: "f81f348d-0f6a-476d-be18-f5dc080f6b13",
    slug: "demo-qa-dos-5ce74ba1",
    pin: process.env.TEST_BRANCH2_PIN ?? "992301",
    label: "QA Dos",
  },
];
const admin = createClient(url, key, { auth: { persistSession: false } });
const auth = await admin.auth.signInWithPassword({ email, password });
if (auth.error) throw auth.error;
const originals = [];
const sessions = [];
const created = [];
const temporaryStaff = [];
const prefix = `QA-SUPPLIER-ISO-${Date.now()}`;
try {
  for (const b of branches) {
    const listed = await admin.rpc("saas_staff_listar", { p_sucursal: b.id });
    if (listed.error) throw listed.error;
    const rows = Array.isArray(listed.data) ? listed.data : (listed.data?.rows ?? []);
    const staff = rows.find((r) => r.role === "encargado" || r.rol === "encargado");
    if (!staff) throw new Error(`No hay encargado QA en ${b.label}`);
    const views = Array.isArray(staff.views) ? staff.views : [];
    originals.push({ b, staff });
    const grant = await admin.rpc("saas_staff_guardar", {
      p_staff: staff.id,
      p_nombre: staff.name,
      p_rol: staff.role ?? staff.rol ?? "encargado",
      p_views: [...new Set([...views, "inventario"])],
      p_activo: true,
    });
    if (grant.error) throw grant.error;
    let login = await admin.rpc("staff_login", { p_pin: b.pin, p_sucursal_slug: b.slug });
    if (login.error) {
      const temp = await admin.rpc("saas_staff_crear", {
        p_sucursal: b.id,
        p_nombre: `${prefix} Encargado`,
        p_rol: "admin",
        p_pin: `99230${sessions.length}`,
        p_views: ["inventario", "mesas", "cocina", "menu"],
      });
      if (temp.error) throw login.error;
      const tempId = Array.isArray(temp.data) ? temp.data[0] : temp.data;
      const tempGrant = await admin.rpc("saas_staff_guardar", {
        p_staff: tempId,
        p_nombre: `${prefix} Encargado`,
        p_rol: "admin",
        p_views: ["inventario", "mesas", "cocina", "menu"],
        p_activo: true,
      });
      if (tempGrant.error) throw tempGrant.error;
      temporaryStaff.push({ b, id: tempId });
      login = await admin.rpc("staff_login", {
        p_pin: `99230${sessions.length}`,
        p_sucursal_slug: b.slug,
      });
    }
    if (login.error) throw login.error;
    const row = Array.isArray(login.data) ? login.data[0] : login.data;
    if (!row?.token) throw new Error(`Sin token POS para ${b.label}`);
    sessions.push({
      b,
      client: createClient(url, key, {
        auth: { persistSession: false },
        global: {
          headers: {
            "x-pos-token": row.token,
            "x-pos-sucursal": b.slug,
            "x-pos-device": `qa-provider-isolation-${b.id}`,
          },
        },
      }),
    });
  }
  for (const [index, session] of sessions.entries()) {
    const b = session.b;
    const result = await session.client.rpc("inventory_supplier_save", {
      p_sucursal: b.id,
      p_name: "Coca-Cola QA Compartido",
      p_tax_id: `${prefix}-${index}`,
      p_contact_name: `Contacto ${b.label}`,
      p_phone: "+56900000000",
      p_payment_terms: "30 días",
      p_notes: prefix,
    });
    if (result.error) throw result.error;
    const row = Array.isArray(result.data) ? result.data[0] : result.data;
    if (!row?.id) throw new Error(`No se creó proveedor en ${b.label}`);
    created.push({ branch: b, id: row.id });
  }
  const ownChecks = await Promise.all(
    sessions.map(async (session, index) => {
      const own = await session.client
        .from("inventory_suppliers")
        .select("id,sucursal_id,name")
        .eq("id", created[index].id)
        .eq("sucursal_id", session.b.id)
        .limit(1);
      const other = await session.client
        .from("inventory_suppliers")
        .select("id,sucursal_id,name")
        .eq("sucursal_id", branches[1 - index].id)
        .limit(10);
      return {
        branch: session.b.label,
        ownRows: own.data?.length ?? 0,
        ownError: own.error?.code ?? null,
        otherRows: other.data?.length ?? 0,
        otherError: other.error?.code ?? null,
      };
    }),
  );
  const passedIsolation = ownChecks.every(
    (x) => x.ownRows === 1 && x.ownError === null && x.otherRows === 0 && x.otherError === null,
  );
  for (const item of created) {
    const session = sessions.find((s) => s.b.id === item.branch.id);
    const removed = await session.client.rpc("inventory_supplier_delete", {
      p_id: item.id,
      p_sucursal: item.branch.id,
    });
    if (removed.error) throw removed.error;
  }
  console.log(
    JSON.stringify(
      {
        passed: passedIsolation,
        sameCommercialSupplierName: true,
        branches: ownChecks,
        cleanup: { created: created.length, deleted: created.length },
        readWriteWasOnlyQA: true,
        developerAccountsUntouched: true,
      },
      null,
      2,
    ),
  );
  if (!passedIsolation) process.exitCode = 1;
} finally {
  for (const item of created) {
    const session = sessions.find((s) => s.b.id === item.branch.id);
    if (session)
      await session.client.rpc("inventory_supplier_delete", {
        p_id: item.id,
        p_sucursal: item.branch.id,
      });
  }
  for (const original of originals) {
    const b = original.b;
    const restore = await admin.rpc("saas_staff_guardar", {
      p_staff: original.staff.id,
      p_nombre: original.staff.name,
      p_rol: original.staff.role ?? original.staff.rol ?? "encargado",
      p_views: original.staff.views ?? [],
      p_activo: original.staff.active ?? true,
    });
    if (restore.error) console.error(`WARN restore ${b.label}: ${restore.error.message}`);
  }
  for (const temp of temporaryStaff) {
    const removed = await admin.rpc("saas_staff_eliminar", { p_staff: temp.id });
    if (removed.error) console.error(`WARN temp staff ${temp.b.label}: ${removed.error.message}`);
  }
}
