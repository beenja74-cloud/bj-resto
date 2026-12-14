import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20260925023500_drop_exact_duplicate_indexes.sql"),
  "utf8",
);

describe("limpieza de índices duplicados", () => {
  it("elimina sólo los duplicados confirmados y conserva los índices canónicos", () => {
    expect(migration).toContain("drop index if exists public.payment_intents_external_idx");
    expect(migration).toContain(
      'drop index if exists public."advisor_fk_cash_movements_cash_movements_session_id_fkey"',
    );
    expect(migration).not.toContain("drop index if exists public.payments_pkey");
    expect(migration).not.toContain(
      "drop index if exists public.payment_intents_provider_external_uidx",
    );
  });
});
