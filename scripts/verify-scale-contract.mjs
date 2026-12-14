import { readFile } from "node:fs/promises";

const root = new URL("..", import.meta.url);
const migration = await readFile(
  new URL("supabase/migrations/20260911211350_scale_outbox_idempotency_and_branch_locks.sql", root),
  "utf8",
);
const expiry = await readFile(
  new URL(
    "supabase/migrations/20260911211412_automate_demo_expiration_and_access_revocation.sql",
    root,
  ),
  "utf8",
);
const queue = await readFile(new URL("src/lib/offline-queue.ts", root), "utf8");

const required = [
  [migration, "pos_command_outbox", "outbox table"],
  [migration, "pos_outbox_claim", "claim function"],
  [migration, "skip locked", "distributed-safe claim"],
  [migration, "pos_try_branch_job_lock", "branch job lock"],
  [expiry, "pos_expire_demo_restaurants", "automatic demo expiry"],
  [expiry, "pos_outbox_enqueue", "expiry event"],
  [queue, "queueContextMatches", "offline branch guard"],
  [queue, "sucursalSlug", "captured branch context"],
];

for (const [content, token, label] of required) {
  if (!content.toLowerCase().includes(token.toLowerCase())) {
    throw new Error(`Missing ${label}: ${token}`);
  }
}

console.log(
  JSON.stringify(
    {
      result: "ok",
      contracts: required.map(([, , label]) => label),
    },
    null,
    2,
  ),
);
