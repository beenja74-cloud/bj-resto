import { readFile, readdir, stat } from "node:fs/promises";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const migrations = join(root, "supabase", "migrations");
const forbiddenInMigrations = [
  /123456/,
  /pruebas?@bjresto\.cl/i,
  /Prueba Uno|Prueba Dos|Sushi Kawa|Taquería El Fuego/i,
  /Datos de prueba/i,
];
const secretPatterns = [
  /SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*['"]?[A-Za-z0-9._-]{20,}/i,
  /service_role_key\s*[:=]\s*['"]?[A-Za-z0-9._-]{20,}/i,
  /postgres(?:ql)?:\/\/[^\s]+/i,
  /YZYsll/i,
];

async function sqlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await sqlFiles(path)));
    else if (entry.isFile() && entry.name.endsWith(".sql")) files.push(path);
  }
  return files;
}

const errors = [];
const migrationFiles = await sqlFiles(migrations);
if (migrationFiles.length === 0) errors.push("supabase/migrations está vacío");

for (const file of migrationFiles) {
  const text = await readFile(file, "utf8");
  const display = relative(root, file);
  for (const pattern of forbiddenInMigrations) {
    if (pattern.test(text)) errors.push(`${display}: contiene datos de prueba (${pattern})`);
  }
  for (const pattern of secretPatterns) {
    if (pattern.test(text))
      errors.push(`${display}: contiene una referencia sensible (${pattern})`);
  }
}

const branchSeedFiles = await sqlFiles(join(root, "supabase", "seeds", "demo", "branches"));
if (branchSeedFiles.length === 0) errors.push("faltan fixtures en supabase/seeds/demo/branches");

const branchFiles = await sqlFiles(join(root, "supabase", "sucursales"));
for (const file of branchFiles) {
  const text = await readFile(file, "utf8");
  const display = relative(root, file);
  if (/create\s+table|alter\s+table|create\s+(or\s+replace\s+)?function/i.test(text)) {
    errors.push(`${display}: una sucursal no puede cambiar el esquema global`);
  }
  if (/saas_(equipo|admins?|desarrolladores|accesos)|user_roles|auth\.users/i.test(text)) {
    errors.push(`${display}: una sucursal no puede gestionar roles o credenciales globales`);
  }
  for (const pattern of secretPatterns) {
    if (pattern.test(text))
      errors.push(`${display}: contiene una referencia sensible (${pattern})`);
  }
}

const rootArtifacts = ["dist", ".output", ".wrangler"];
for (const name of rootArtifacts) {
  try {
    const info = await stat(join(root, name));
    if (info.isDirectory()) {
      console.warn(`Aviso: ${name}/ es un artefacto generado y no debe editarse como fuente.`);
    }
  } catch {
    // El artefacto no existe: estado ideal para una copia fuente limpia.
  }
}

if (errors.length) {
  console.error("Estructura Supabase inválida:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(
  `OK: ${migrationFiles.length} migraciones canónicas, ${branchSeedFiles.length} fixtures demo y ${branchFiles.length} archivos opcionales de sucursal revisados.`,
);
