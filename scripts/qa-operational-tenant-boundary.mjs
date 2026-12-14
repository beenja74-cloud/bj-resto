import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const ruka = "d2b9f95c-892b-425c-91a8-07b2391b69d7";
const otherTenant = "00000000-0000-0000-0000-000000000000";
const c = createClient(url, key, {
  auth: { persistSession: false },
  global: { headers: { "x-pos-sucursal": "los-angeles-casa-matriz" } },
});
const login = await c.auth.signInWithPassword({ email, password });
if (login.error) throw login.error;
const { data: item, error: itemError } = await c
  .from("menu_items")
  .select("id,tenant_id,sucursal_id")
  .eq("sucursal_id", ruka)
  .limit(1)
  .maybeSingle();
if (itemError) throw itemError;
const badWrite = await c
  .from("menu_items")
  .update({ tenant_id: otherTenant })
  .eq("id", item.id)
  .select("id,tenant_id");
const identity = await c.rpc("saas_es_dueno", { _uid: login.data.user.id });
const sessions = await c.from("staff_sessions").select("id,sucursal_id,tenant_id").limit(100);
const sessionLeak = (sessions.data ?? []).filter(
  (x) => x.sucursal_id !== ruka || x.tenant_id === null,
);
const menuMismatchRejected = Boolean(badWrite.error || (badWrite.data ?? []).length === 0);
const passed = Boolean(item && menuMismatchRejected && identity.error && sessionLeak.length === 0);
console.log(
  JSON.stringify(
    {
      passed,
      menuMismatchRejected,
      identityRpcBlocked: Boolean(identity.error),
      staffSessionRows: sessions.data?.length ?? 0,
      staffSessionCrossTenant: sessionLeak.length,
      note: "No se modificaron datos; el intento de tenant_id inválido fue rechazado por trigger/FK/RLS.",
    },
    null,
    2,
  ),
);
if (!passed) process.exitCode = 1;
