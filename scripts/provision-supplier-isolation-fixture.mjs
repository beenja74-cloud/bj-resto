import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
if (!url || !key || !email || !password) throw new Error("Faltan credenciales QA");
const branchId = "f81f348d-0f6a-476d-be18-f5dc080f6b13";
const pin = "992301";
const name = `QA Supplier Isolation ${Date.now()}`;
const c = createClient(url, key, { auth: { persistSession: false } });
const auth = await c.auth.signInWithPassword({ email, password });
if (auth.error) throw auth.error;
const created = await c.rpc("saas_staff_crear", {
  p_sucursal: branchId,
  p_nombre: name,
  p_rol: "admin",
  p_pin: pin,
  p_views: ["inventario", "inventario_ver", "mesas", "cocina", "menu"],
});
if (created.error) throw created.error;
const id = created.data;
const saved = await c.rpc("saas_staff_guardar", {
  p_staff: id,
  p_nombre: name,
  p_rol: "admin",
  p_views: ["inventario", "inventario_ver", "mesas", "cocina", "menu"],
  p_activo: true,
});
if (saved.error) throw saved.error;
const listed = await c.rpc("saas_staff_listar", { p_sucursal: branchId });
if (listed.error) throw listed.error;
const rows = Array.isArray(listed.data) ? listed.data : (listed.data?.rows ?? []);
const row = rows.find((x) => x.id === id);
const ready = Boolean(row && (row.role === "admin" || row.views?.includes("inventario")));
console.log(JSON.stringify({ id, name, pin, branchId, row, ready }, null, 2));
if (!ready) process.exitCode = 1;
