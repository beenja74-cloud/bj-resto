import { readFile } from "node:fs/promises";
const migration = await readFile(
  new URL("../supabase/migrations/20260912202000_security_alerts_devteam.sql", import.meta.url),
  "utf8",
);
const panel = await readFile(
  new URL("../src/components/pos/saas/SecurityAlertsPanel.tsx", import.meta.url),
  "utf8",
);
const required = [
  "security_alerts",
  "failed_login_burst",
  "security_alert_emit",
  "security_alerts_list",
  "security_alert_ack",
  "saas_es_superadmin",
  "pg_column_size(details) <= 8192",
  "enable row level security",
];
for (const token of required)
  if (
    !migration.toLowerCase().includes(token.toLowerCase()) &&
    !panel.toLowerCase().includes(token.toLowerCase())
  )
    throw new Error(`Falta contrato de alertas: ${token}`);
for (const forbidden of ["pin_hash", "password", "service_role_key", "created_ip"])
  if (migration.includes(forbidden))
    throw new Error(`No debe almacenarse secreto/campo sensible: ${forbidden}`);
if (!/only devteam|sólo devteam/i.test(panel))
  throw new Error("El panel debe declarar alcance exclusivo DevTeam");
console.log(
  JSON.stringify(
    { passed: true, checks: required, noSensitiveFields: true, devteamOnly: true },
    null,
    2,
  ),
);
