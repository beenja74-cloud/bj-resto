import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
if (!url || !key || !email || !password) throw new Error("Faltan credenciales TEST_SUPABASE_*");
const c = createClient(url, key, { auth: { persistSession: false } });
const login = await c.auth.signInWithPassword({ email, password });
if (login.error) throw login.error;
const panel = await c.rpc("saas_panel_json");
if (panel.error) throw panel.error;
const branch = (Array.isArray(panel.data) ? panel.data : []).find(
  (row) => row.slug === (process.env.TEST_BRANCH_SLUG ?? "los-angeles-casa-matriz"),
);
if (!branch) throw new Error("Sucursal QA no encontrada");
const malformed = await c.rpc("saas_carta_personalizacion_guardar", {
  p_sucursal: branch.id,
  p_enabled: true,
  p_config: [],
});
const oversized = await c.rpc("saas_carta_personalizacion_guardar", {
  p_sucursal: branch.id,
  p_enabled: true,
  p_config: { payload: "x".repeat(51000) },
});
const direct = await c.from("carta_customizaciones").select("sucursal_id").limit(1);
const publicFallback = await c.rpc("carta_personalizacion_publica", { p_sucursal: branch.id });
const resetOne = await c.rpc("saas_carta_personalizacion_reset", { p_sucursal: branch.id });
const resetTwo = await c.rpc("saas_carta_personalizacion_reset", { p_sucursal: branch.id });
const passed =
  Boolean(malformed.error) &&
  Boolean(oversized.error) &&
  (Boolean(direct.error) || (direct.data?.length ?? 0) === 0) &&
  !publicFallback.error &&
  !resetOne.error &&
  !resetTwo.error;
console.log(
  JSON.stringify(
    {
      passed,
      branch: { id: branch.id, slug: branch.slug, diaPagado: branch.dia_pagado },
      malformedConfig: { rejected: Boolean(malformed.error), code: malformed.error?.code ?? null },
      oversizedConfig: { rejected: Boolean(oversized.error), code: oversized.error?.code ?? null },
      directTable: {
        blocked: Boolean(direct.error) || (direct.data?.length ?? 0) === 0,
        code: direct.error?.code ?? null,
      },
      publicFallback: {
        noServerError: !publicFallback.error,
        returned: publicFallback.data ? "config" : "null",
      },
      resetIdempotence: { first: !resetOne.error, second: !resetTwo.error },
      note: "Ejercicio controlado: no simula caída real ni altera cuentas DevTeam; sólo usa errores de validación y reset QA.",
    },
    null,
    2,
  ),
);
if (!passed) process.exitCode = 1;
