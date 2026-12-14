import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20260925023000_revoke_anon_admin_dml_grants.sql"),
  "utf8",
);

describe("grants administrativos del rol anon", () => {
  it("revoca DML directo en tablas de plataforma", () => {
    for (const table of [
      "saas_admin_correos",
      "saas_equipo_correos",
      "saas_estilo",
      "saas_portada",
      "saas_restaurantes",
      "saas_sucursales",
      "tenant_repair_quarantine",
    ]) {
      expect(migration).toContain(`public.${table}`);
    }
    expect(migration).toContain("revoke insert, update, delete");
    expect(migration).toContain("from anon");
  });
});
