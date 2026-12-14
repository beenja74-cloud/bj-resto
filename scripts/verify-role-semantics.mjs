import { readFile } from "node:fs/promises";

const root = new URL("..", import.meta.url);
const migration = await readFile(
  new URL("supabase/migrations/20260912103000_role_semantics_contract.sql", root),
  "utf8",
);
const access = await readFile(new URL("src/lib/access.ts", root), "utf8");
const hook = await readFile(new URL("src/hooks/use-saas-admin.ts", root), "utf8");

const checks = [
  [migration.includes("saas_es_tenant_admin"), "tenant admin function"],
  [migration.includes("saas_es_platform_superadmin"), "platform superadmin function"],
  [migration.includes("LEGACY COMPATIBILITY ALIAS"), "legacy alias documented"],
  [
    access.includes('export type PlatformRole = "superadmin" | "dueno" | "operador"'),
    "platform role type",
  ],
  [!access.match(/v === "superadmin"/), "POS normalization does not collapse superadmin"],
  [hook.includes("esSuperadminSaas"), "global hook uses explicit superadmin"],
];

const failed = checks.filter(([ok]) => !ok).map(([, name]) => name);
if (failed.length) {
  console.error(JSON.stringify({ result: "failed", failed }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ result: "ok", checks: checks.map(([, name]) => name) }, null, 2));
