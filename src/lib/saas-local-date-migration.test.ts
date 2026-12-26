import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../supabase/migrations/20261226000000_saas_fecha_local_chile.sql", import.meta.url),
  "utf8",
);

describe("migración SaaS de fecha local chilena", () => {
  it("mantiene el calendario de sucursales en America/Santiago", () => {
    expect(migration).toContain("America/Santiago");
    expect(migration).toContain("saas_agregar_dias");
    expect(migration).toContain("saas_activar_hoy");
    expect(migration).toContain("saas_estado");
    expect(migration).toContain("create or replace view public.saas_panel");
    expect(migration).toContain("saas_sucursales_publicas");
  });
});
