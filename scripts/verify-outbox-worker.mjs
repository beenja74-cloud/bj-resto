import { readFile } from "node:fs/promises";

const root = new URL("..", import.meta.url);
const worker = await readFile(
  new URL("supabase/functions/bjresto-outbox-worker/index.ts", root),
  "utf8",
);
const deployment = await readFile(
  new URL("supabase/functions/bjresto-outbox-worker/README.md", root),
  "utf8",
);
const contract = `${worker}\n${deployment}`;

if (!/verify_jwt\s*[:=]\s*false/i.test(deployment)) {
  throw new Error(
    "El servicio debe desactivar verify_jwt y autenticar la secret key en el handler",
  );
}

const required = [
  ["pos_outbox_claim", "claim concurrente"],
  ["pos_outbox_complete", "finalización idempotente"],
  ["pos_outbox_fail", "reintento controlado"],
  ["SUPABASE_SERVICE_ROLE_KEY", "credencial sólo servidor"],
  ["RESEND_API_KEY", "clave de Resend sólo servidor"],
  ['withSupabase({ auth: "secret" }', "autenticación service-to-service"],
  ["pos_outbox_worker_audit", "auditoría interna"],
  ["reserva.solicitud_recibida", "evento de nueva reserva"],
  ["bdm-lounge", "filtro exclusivo de BDM"],
  ["diego.almendras103@gmail.com", "destinatario BDM autorizado"],
  ["api.resend.com/emails", "endpoint transaccional Resend"],
  ["Idempotency-Key", "prevención de duplicados de correo"],
  ["sanitizedEvent", "payload sanitizado"],
  ["precios", "protección explícita de precios"],
];

for (const [token, label] of required) {
  if (!contract.toLowerCase().includes(token.toLowerCase())) {
    throw new Error(`Falta ${label}: ${token}`);
  }
}

for (const forbidden of ["unit_price", "amount", "price", "card_number", "pin"]) {
  if (worker.includes(`event.${forbidden}`) || worker.includes(`payload.${forbidden}`)) {
    throw new Error(`El worker no debe leer datos sensibles: ${forbidden}`);
  }
}

console.log(JSON.stringify({ result: "ok", checks: required.map(([, label]) => label) }, null, 2));
