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

const jwtEnabled = /verify_jwt\s*[:=]\s*true/i.test(deployment);
if (!jwtEnabled) {
  throw new Error(
    "Falta autenticación de la función: verify_jwt=true en el contrato de despliegue",
  );
}

const required = [
  ["pos_outbox_claim", "claim concurrente"],
  ["pos_outbox_complete", "finalización idempotente"],
  ["pos_outbox_fail", "reintento controlado"],
  ["SUPABASE_SERVICE_ROLE_KEY", "secreto sólo servidor"],
  ["pos_outbox_worker_audit", "auditoría interna de staging"],
  ["internal_staging", "modo interno sin webhook"],
  ["sanitizedEvent", "payload sanitizado"],
  ["payload completo", "exclusión de datos sensibles"],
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
