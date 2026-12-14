import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const required = ["TEST_SUPABASE_URL", "TEST_SUPABASE_KEY", "QA_ADMIN_EMAIL", "QA_ADMIN_PASSWORD"];
for (const name of required)
  if (!process.env[name])
    throw new Error(`Falta variable ${name}; no se guardan credenciales en el repositorio`);

const A = {
  id: "d2b9f95c-892b-425c-91a8-07b2391b69d7",
  name: "QA_CROSS_BRANCH_STAFF_A",
  pin: process.env.QA_BRANCH_A_PIN,
};
const B = {
  id: "f81f348d-0f6a-476d-be18-f5dc080f6b13",
  name: "QA_CROSS_BRANCH_STAFF_B",
  pin: process.env.QA_BRANCH_B_PIN,
};
if (!A.pin || !B.pin) throw new Error("Faltan QA_BRANCH_A_PIN o QA_BRANCH_B_PIN");

const client = createClient(process.env.TEST_SUPABASE_URL, process.env.TEST_SUPABASE_KEY, {
  auth: { persistSession: false },
});
const login = await client.auth.signInWithPassword({
  email: process.env.QA_ADMIN_EMAIL,
  password: process.env.QA_ADMIN_PASSWORD,
});
if (login.error)
  throw new Error(`No se pudo autenticar el administrador QA: ${login.error.message}`);

for (const branch of [A, B]) {
  const existing = await client
    .from("saas_staff")
    .select("id")
    .eq("sucursal_id", branch.id)
    .eq("nombre", branch.name)
    .limit(1);
  if (existing.error) throw existing.error;
  if (existing.data?.length) {
    console.log(
      JSON.stringify({ action: "kept", branch: branch.id, staffId: existing.data[0].id }),
    );
    continue;
  }
  const created = await client.rpc("saas_staff_crear", {
    p_sucursal: branch.id,
    p_nombre: branch.name,
    p_rol: "admin",
    p_pin: branch.pin,
    p_views: ["mesas", "cocina", "menu", "inventario"],
  });
  if (created.error)
    throw new Error(`No se pudo crear fixture ${branch.name}: ${created.error.message}`);
  console.log(JSON.stringify({ action: "created", branch: branch.id, staffId: created.data }));
}

console.log("QA_SEED_COMPLETED");
