import { validateQaStagingTarget } from "./qa-staging-target.mjs";
import { createClient } from "@supabase/supabase-js";

validateQaStagingTarget(process.env.TEST_SUPABASE_URL, process.env.TEST_STAGING_PROJECT_REF);
const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_KEY;
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const branch = "los-angeles-casa-matriz";
if (!email || !password) throw new Error("Faltan TEST_EMAIL y TEST_PASSWORD");
const auth = createClient(url, key, {
  auth: { persistSession: false },
  global: { headers: { "x-pos-sucursal": branch } },
});
const login = await auth.auth.signInWithPassword({ email, password });
if (login.error) throw login.error;
const run = Date.now();
const phone = `569900${String(run).slice(-6)}`;
const customer = await auth.rpc("pos_cliente_guardar", {
  p_telefono: phone,
  p_nombre: `QA Rewards ${run}`,
  p_email: `qa-rewards-${run}@example.invalid`,
  p_consentimiento_fidelidad: true,
  p_consentimiento_concurso: false,
  p_consentimiento_version: "qa-rewards-v1",
});
if (customer.error) throw customer.error;
const c = Array.isArray(customer.data) ? customer.data[0] : customer.data;
if (!c?.id || !c.avatar_seed) throw new Error("Cliente QA sin avatar_seed");
const benefit = await auth.rpc("pos_cliente_beneficio_guardar", {
  p_nombre: `QA ${run} · Bebida litro`,
  p_comidas_meta: 3,
  p_minimo_por_visita: 20000,
  p_recompensa: "Bebida de litro",
  p_activo: true,
  p_prioridad: 1,
});
if (benefit.error) throw benefit.error;
const discount = await auth.rpc("pos_cliente_descuento_guardar", {
  p_cliente_id: c.id,
  p_tipo: "porcentaje",
  p_valor: 15,
  p_motivo: "QA familiar/influencer",
  p_max_usos: 1,
});
if (discount.error) throw discount.error;
const identity = await auth.rpc("pos_cliente_identidad_validar", { p_telefono: phone });
if (identity.error) throw identity.error;
const identityRow = Array.isArray(identity.data) ? identity.data[0] : identity.data;
if (
  !identityRow?.cliente_id ||
  identityRow.descuento_tipo !== "porcentaje" ||
  Number(identityRow.descuento_valor) !== 15
)
  throw new Error("Validación mínima no devolvió descuento");
const visits = [];
for (let i = 0; i < 3; i += 1) {
  const visit = await auth.rpc("pos_cliente_visita", {
    p_cliente_id: c.id,
    p_mesa: `QA${i + 1}`,
    p_total: 20000,
    p_items: [{ name: "Consumo QA", qty: 1, total: 20000 }],
    p_por: "QA Rewards",
  });
  if (visit.error) throw visit.error;
  visits.push(Array.isArray(visit.data) ? visit.data[0] : visit.data);
}
const last = visits.at(-1);
if (!last?.premio_listo || last.premio !== "Bebida de litro")
  throw new Error("El beneficio no se otorgó al tercer consumo elegible");
console.log(
  JSON.stringify(
    {
      passed: true,
      branch,
      customer: { id: c.id, avatarSeed: c.avatar_seed, consent: c.consentimiento_fidelidad },
      discount: {
        tipo: identityRow.descuento_tipo,
        valor: identityRow.descuento_valor,
        motivo: identityRow.descuento_motivo,
      },
      benefit: { threshold: 3, minimum: 20000, reward: last.premio, granted: last.premio_listo },
      qaOnly: true,
    },
    null,
    2,
  ),
);
await auth.auth.signOut();
