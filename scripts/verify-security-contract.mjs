import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const migrationsDir = join(root, "supabase", "migrations");
const requiredFiles = [
  "20260912191513_revoke_direct_internal_table_grants.sql",
  "20260912191819_explicit_deny_internal_tables_and_graphql.sql",
  "20260926000500_staff_rut_branch_login.sql",
  "20260926013000_sensitive_input_db_first_guardrails.sql",
];
const deniedTables = [
  "pos_cliente_beneficios",
  "pos_cliente_beneficios_otorgados",
  "pos_cliente_descuentos",
  "saas_acceso_intentos",
  "saas_auditorias_web",
  "saas_avisos_cobro",
  "saas_clientes_privados",
  "saas_cobros",
  "saas_colaboraciones",
  "saas_demo_rate_limits",
  "saas_usuarios_privados",
  "staff_login_attempts",
];
const errors = [];
const warnings = [];

const files = await readdir(migrationsDir);
for (const file of requiredFiles) {
  if (!files.includes(file)) errors.push(`falta migración canónica: ${file}`);
}

const revoke = await readFile(join(migrationsDir, requiredFiles[0]), "utf8");
const deny = await readFile(join(migrationsDir, requiredFiles[1]), "utf8");
const staffRut = await readFile(join(migrationsDir, requiredFiles[2]), "utf8");
const dbFirst = await readFile(join(migrationsDir, requiredFiles[3]), "utf8");

for (const table of ["staff_rut_private", "staff_identity_attempts"]) {
  if (
    !new RegExp(
      `revoke\\s+all\\s+on\\s+public\\.${table}\\s+from\\s+public\\s*,\\s*anon\\s*,\\s*authenticated`,
      "i",
    ).test(staffRut)
  ) {
    errors.push(`tabla privada de RUT sin REVOKE ALL explícito: ${table}`);
  }
  const policy = new RegExp(
    `on\\s+public\\.${table}\\s+for\\s+all\\s+to\\s+anon\\s*,\\s*authenticated\\s+using\\s*\\(false\\)\\s+with\\s+check\\s*\\(false\\)`,
    "i",
  );
  if (!policy.test(staffRut)) errors.push(`tabla privada de RUT sin política deny-all: ${table}`);
}
if (!/extensions\.hmac\(v_canonical,\s*v_key,\s*'sha256'\)/i.test(staffRut)) {
  errors.push("la migración de RUT no protege el identificador con HMAC de Vault");
}
if (
  !/and\s+r\.rut_hmac\s*=\s*v_hash/i.test(staffRut) ||
  !/crypt\(p_pin,\s*s\.pin_hash\)/i.test(staffRut)
) {
  errors.push("el login no exige coincidencia simultánea de RUT y PIN");
}
if (!/revoke\s+all\s+on\s+function\s+public\.staff_rut_canonical\(text\)/i.test(dbFirst)) {
  errors.push("el canonizador de RUT no está cerrado al cliente");
}
if (
  !/revoke\s+all\s+on\s+public\.staff_rut_private\s+from\s+public,\s*anon,\s*authenticated/i.test(
    dbFirst,
  )
) {
  errors.push("la tabla privada de RUT no está cerrada al cliente");
}
const authContext = await readFile(join(root, "src", "lib", "auth-context.tsx"), "utf8");
if (/normalizeRut\s*\(/.test(authContext)) {
  errors.push("auth-context vuelve a validar/canonizar RUT en el navegador");
}
const demo = await readFile(join(root, "src", "lib", "demo.ts"), "utf8");
if (/URLSearchParams\(\{\s*c:|URLSearchParams\(\{[^}]*clave/i.test(demo)) {
  errors.push("el flujo de demo vuelve a poner credenciales en la URL");
}
for (const script of [
  "e2e-security-alerts.mjs",
  "e2e-branch-chief-security.mjs",
  "e2e-inventory-suppliers.mjs",
  "qa-session-cache-rls-stress.mjs",
  "cleanup-inventory-suppliers-qa.mjs",
]) {
  const source = await readFile(join(root, "scripts", script), "utf8");
  if (!/p_rut\s*:\s*[\w.]+/i.test(source) || !/TEST_STAFF_RUT/.test(source)) {
    errors.push(`E2E activo sin RUT QA explícito en staff_login: ${script}`);
  }
}
const scriptsDir = join(root, "scripts");
for (const script of await readdir(scriptsDir)) {
  if (
    !/^(e2e|qa|cleanup|seed-qa|provision|verify-qa).*\.mjs$/i.test(script) ||
    script.endsWith(".test.mjs")
  ) {
    continue;
  }
  const source = await readFile(join(scriptsDir, script), "utf8");
  if (/createClient\(|SUPABASE_URL/i.test(source) && !/validateQaStagingTarget\(/.test(source)) {
    errors.push(`script QA remoto sin guard de staging: ${script}`);
  }
}

for (const table of deniedTables) {
  if (!new RegExp(`\\b${table}\\b`, "i").test(deny)) {
    errors.push(`tabla interna ausente de la migración deny: ${table}`);
  }
}
if (!/using\s*\(false\)/i.test(deny) || !/with\s+check\s*\(false\)/i.test(deny)) {
  errors.push("la migración deny no contiene USING (false) y WITH CHECK (false)");
}
if (!/to\s+anon\s*,\s*authenticated/i.test(deny)) {
  errors.push("la política deny no está dirigida explícitamente a anon y authenticated");
}
for (const table of deniedTables.slice(0, 4)) {
  if (!new RegExp(`revoke\\s+all\\s+on\\s+table[^;]*\\b${table}\\b`, "is").test(revoke)) {
    warnings.push(`no se encontró REVOKE ALL individual para ${table}; confirmar grants remotos`);
  }
}

const allMigrationText = (
  await Promise.all(
    files
      .filter((file) => file.endsWith(".sql"))
      .map((file) => readFile(join(migrationsDir, file), "utf8")),
  )
).join("\n");
if (/TEST_SUPABASE_(URL|KEY)|sb_publishable_/i.test(allMigrationText)) {
  errors.push("las migraciones contienen configuración de QA o claves publicables");
}
if (
  /SUPABASE_SERVICE_ROLE_KEY\s*[:=]|service_role_key\s*[:=]|postgres(?:ql)?:\/\//i.test(
    allMigrationText,
  )
) {
  errors.push("las migraciones contienen un patrón de secreto o conexión sensible");
}

const result = {
  passed: errors.length === 0,
  requiredFiles,
  deniedTables: deniedTables.length,
  errors,
  warnings,
  note: "Validación estática: no demuestra el estado remoto de Supabase ni habilita Password Protection.",
};
console.log(JSON.stringify(result, null, 2));
if (errors.length) process.exitCode = 1;
