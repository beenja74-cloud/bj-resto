import { readFile } from "node:fs/promises";

const root = new URL("..", import.meta.url);
const orders = await readFile(new URL("src/store/pos/slices/orders.ts", root), "utf8");
const helper = await readFile(new URL("src/lib/server-order-line.ts", root), "utf8");
const migration = await readFile(
  new URL("supabase/migrations/20260911190001_phase3_server_order_line_seat.sql", root),
  "utf8",
);

const required = [
  [orders, "buildServerOrderLineRpc", "POS usa contrato server-side"],
  [helper, "pos_order_line_create", "RPC de línea idempotente"],
  [helper, "p_client_key", "client_key estable"],
  [migration, "trg_pos_order_line_server_price", "trigger de precio servidor"],
  [migration, "p_seat", "asiento conservado"],
  [migration, "on conflict (sucursal_id, client_key)", "deduplicación por sucursal"],
];

for (const [content, token, label] of required) {
  if (!content.toLowerCase().includes(token.toLowerCase()))
    throw new Error(`Falta ${label}: ${token}`);
}

if (/kind:\s*"insert"[\s\S]{0,220}table:\s*"order_lines"/.test(orders))
  throw new Error("El POS todavía inserta order_lines directamente");
if (helper.includes("p_price") || helper.includes("p_unit_price"))
  throw new Error("El cliente envía precio a la RPC");

console.log(
  JSON.stringify({ result: "ok", phase: 3, checks: required.map(([, , label]) => label) }, null, 2),
);
