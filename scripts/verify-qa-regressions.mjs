import { readFile } from "node:fs/promises";

const root = new URL("..", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");

const demo = await read("src/routes/demo.tsx");
const auth = await read("src/routes/auth.tsx");
const ingreso = await read("src/routes/ingreso.tsx");
const garzon = await read("src/routes/garzon.tsx");

const checks = [
  ["demo importa Check", /\bCheck,/.test(demo)],
  ["auth importa Check", /\bCheck,/.test(auth)],
  ["demo usa SSR desactivado", /createFileRoute\("\/demo"\)[\s\S]*?ssr:\s*false/.test(demo)],
  [
    "ingreso usa SSR desactivado",
    /createFileRoute\("\/ingreso"\)[\s\S]*?ssr:\s*false/.test(ingreso),
  ],
  ["garzon usa SSR desactivado", /createFileRoute\("\/garzon"\)[\s\S]*?ssr:\s*false/.test(garzon)],
  ["garzon contiene alcance de equipo", garzon.includes('"Todo el equipo"')],
];

const failed = checks.filter(([, ok]) => !ok);
for (const [label, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"} ${label}`);
if (failed.length) process.exit(1);
console.log("QA regression guards passed");
