import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const root = process.argv[2] ?? ".output/public";
const forbidden = [
  { name: "Supabase service role", pattern: /service[_-]?role|SUPABASE_SERVICE_ROLE_KEY/i },
  { name: "Supabase secret key", pattern: /sb_secret_[A-Za-z0-9_-]{20,}/i },
  { name: "database connection string", pattern: /(?:postgres|mysql|mysql2):\/\/[^\s"']+/i },
  {
    name: "server credential variable",
    pattern: /(?:DATABASE_URL|JWT_SECRET|MERCADOPAGO_ACCESS_TOKEN|WEBHOOK_SECRET)\s*[:=]/i,
  },
  { name: "private key", pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i },
];

async function filesIn(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await filesIn(path)));
    else files.push(path);
  }
  return files;
}

let files;
try {
  files = await filesIn(root);
} catch (error) {
  console.error(`No se pudo leer ${root}:`, error.message);
  process.exit(2);
}

const findings = [];
for (const file of files) {
  const content = await readFile(file, "utf8");
  for (const rule of forbidden) {
    if (rule.pattern.test(content)) findings.push(`${rule.name}: ${file}`);
  }
}

if (findings.length) {
  console.error("Secretos o credenciales de servidor detectados en el bundle cliente:");
  for (const finding of findings) console.error(`- ${finding}`);
  process.exit(1);
}

console.log(
  `OK: ${files.length} archivos públicos revisados; no se detectaron secretos de servidor.`,
);
