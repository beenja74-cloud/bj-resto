import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL,
  password = process.env.TEST_PASSWORD;
const branch = "Los Angeles QA Trial";
const c = createClient(url, key, { auth: { persistSession: false } });
const anon = createClient(url, key, { auth: { persistSession: false } });
const invalid = [];
for (const args of [
  {
    p_nombre: "QA Trial",
    p_email: "qa-trial-invalid@example.invalid",
    p_telefono: "56912345678",
    p_negocio: branch,
    p_sucursal: "Casa matriz",
    p_acepta_privacidad: false,
    p_honeypot: null,
  },
  {
    p_nombre: "QA Trial",
    p_email: "qa-trial-bot@example.invalid",
    p_telefono: "56912345678",
    p_negocio: branch,
    p_sucursal: "Casa matriz",
    p_acepta_privacidad: true,
    p_honeypot: "bot",
  },
]) {
  const r = await anon.rpc("saas_demo_solicitar_revision", args);
  if (!r.error) throw new Error("La validación negativa no rechazó la solicitud");
  invalid.push(r.error.message);
}
const a = await c.auth.signInWithPassword({ email, password });
if (a.error) throw a.error;
const trialEmail = `qa-trial-${Date.now()}@example.invalid`;
const submitted = await anon.rpc("saas_demo_solicitar_revision", {
  p_nombre: "QA Cliente Trial",
  p_email: trialEmail,
  p_telefono: "56912345678",
  p_negocio: branch,
  p_sucursal: "Casa matriz",
  p_ciudad: "Los Angeles",
  p_tipo_negocio: "Restaurante",
  p_mensaje: "Prueba QA de periodo trial",
  p_acepta_privacidad: true,
  p_honeypot: null,
});
if (submitted.error) throw submitted.error;
const row = Array.isArray(submitted.data) ? submitted.data[0] : submitted.data;
if (!row?.id || row.estado !== "pendiente")
  throw new Error("La solicitud de trial no quedó pendiente");
const discarded = await c.rpc("saas_demo_estado", { p_id: row.id, p_estado: "descartado" });
if (discarded.error) throw discarded.error;
console.log(
  JSON.stringify(
    {
      passed: true,
      negativeValidation: invalid,
      submitted: { id: row.id, email: trialEmail, estadoInicial: row.estado },
      cleanup: { estadoFinal: "descartado", accessProvisioned: false, credentialsCreated: false },
    },
    null,
    2,
  ),
);
await c.auth.signOut();
