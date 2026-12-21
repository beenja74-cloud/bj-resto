import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261220212500_staff_error_catalog.sql",
  "utf8",
);

describe("catálogo de errores del CRUD de personal", () => {
  it("declara códigos estables y un helper de error de negocio", () => {
    expect(migration).toContain("create table if not exists public.staff_error_catalog");
    expect(migration).toContain("RUT_YA_ASIGNADO_EN_SUCURSAL");
    expect(migration).toContain("PIN_YA_ASIGNADO_EN_SUCURSAL");
    expect(migration).toContain("PERSONAL_NO_ENCONTRADO");
    expect(migration).toContain("create or replace function public.staff_error_raise");
    expect(migration).toContain("message = p_code");
  });

  it("clasifica sólo la restricción de RUT como conflicto de RUT", () => {
    const occurrences = migration.match(/if v_constraint = 'staff_rut_private_branch_rut_uq'/g);
    expect(occurrences).toHaveLength(3);
    expect(migration).toContain("get stacked diagnostics v_constraint = constraint_name");
    expect(migration).toContain("raise;");
  });

  it("serializa altas y cambios del mismo RUT dentro de la sucursal", () => {
    expect(migration).toContain("pg_advisory_xact_lock");
    expect(migration).toContain(
      "hashtextextended(p_sucursal::text || ':' || encode(v_hash, 'hex'), 0)",
    );
  });

  it("mantiene permisos restringidos en tabla y funciones internas", () => {
    expect(migration).toContain(
      "revoke all on public.staff_error_catalog from public, anon, authenticated",
    );
    expect(migration).toContain(
      "revoke all on function public.staff_error_raise(text, text) from public, anon, authenticated",
    );
    expect(migration).toContain("grant execute on function public.saas_staff_crear");
    expect(migration).toContain("grant execute on function public.saas_staff_rut_guardar");
  });
});
