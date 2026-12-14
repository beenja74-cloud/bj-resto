import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const slug = process.env.TEST_BRANCH_SLUG ?? "los-angeles-casa-matriz";
if (!url || !key || !email || !password) throw new Error("Faltan credenciales TEST_SUPABASE_*");

const c = createClient(url, key, { auth: { persistSession: false } });
const login = await c.auth.signInWithPassword({ email, password });
if (login.error) throw login.error;
const panel = await c.rpc("saas_panel_json");
if (panel.error) throw panel.error;
const branch = (Array.isArray(panel.data) ? panel.data : []).find((row) => row.slug === slug);
if (!branch) throw new Error(`Sucursal no encontrada: ${slug}`);
const id = branch.id;
const config = {
  preset: "festiva",
  layout: "cards",
  featured_sections: ["Favoritos QA", "Nuevos QA"],
  hero_title: "Carta QA reversible",
  hero_subtitle: "Prueba de personalización avanzada",
  show_prices: true,
  show_allergens: true,
  card_radius: 24,
  theme: { title: "Carta QA reversible", brand_hex: "#7C3AED", tagline: "No es producción" },
};
const saved = await c.rpc("saas_carta_personalizacion_guardar", {
  p_sucursal: id,
  p_enabled: true,
  p_config: config,
});
if (saved.error) throw saved.error;
const admin = await c.rpc("saas_carta_personalizacion_admin", { p_sucursal: id });
if (admin.error) throw admin.error;
const publicOn = await c.rpc("carta_personalizacion_publica", { p_sucursal: id });
if (publicOn.error) throw publicOn.error;
const direct = await c
  .from("carta_customizaciones")
  .select("sucursal_id,enabled")
  .eq("sucursal_id", id)
  .limit(1);
const reset = await c.rpc("saas_carta_personalizacion_reset", { p_sucursal: id });
if (reset.error) throw reset.error;
const publicOff = await c.rpc("carta_personalizacion_publica", { p_sucursal: id });
if (publicOff.error) throw publicOff.error;
const directBlocked = Boolean(direct.error) || (direct.data?.length ?? 0) === 0;
const publicGate = branch.dia_pagado
  ? publicOn.data?.hero_title === config.hero_title
  : publicOn.data === null;
const fallback = publicOff.data === null;
const passed = !saved.error && !admin.error && publicGate && fallback && directBlocked;
console.log(
  JSON.stringify(
    {
      passed,
      branch: { id, slug: branch.slug, diaPagado: branch.dia_pagado, activa: branch.activa },
      crud: {
        save: !saved.error,
        adminReadRows: Array.isArray(admin.data) ? admin.data.length : admin.data ? 1 : 0,
        reset: !reset.error,
        cleanup: "reset-disabled",
      },
      publicGate: {
        passed: publicGate,
        returnedWhenEnabled: publicOn.data ? "custom-config" : null,
        expected: branch.dia_pagado ? "custom-config" : "null-fallback",
      },
      fallback: {
        passed: fallback,
        returnedAfterReset: publicOff.data ? "unexpected-config" : "null-fallback",
      },
      directTable: {
        blocked: directBlocked,
        errorCode: direct.error?.code ?? null,
        rows: direct.data?.length ?? 0,
      },
      note: "Fixture QA creada, verificada y deshabilitada mediante reset; no se tocaron cuentas DevTeam.",
    },
    null,
    2,
  ),
);
if (!passed) process.exitCode = 1;
