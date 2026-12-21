import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261220121000_guard_pos_to_active_branch_scope.sql",
  "utf8",
);

describe("barrera POS para sucursales operativas", () => {
  it("exige sucursal activa y no archivada ni con restaurante archivado", () => {
    expect(migration).toContain("s.activa is true");
    expect(migration).toContain("coalesce(s.archivada, false) is false");
    expect(migration).toContain("coalesce(r.archivada, false) is false");
  });

  it("hace que RLS niegue incluso al superadmin una sucursal no operativa", () => {
    const helper = migration.slice(
      migration.indexOf("create or replace function public.pos_pertenece_a_sucursal"),
      migration.indexOf("create or replace function public.tenant_rls_can_access"),
    );
    expect(helper).toContain("public.pos_sucursal_operativa(p_sucursal)");
    expect(helper).toContain("public.saas_es_superadmin(auth.uid())");
  });

  it("expone scope resuelto por servidor y endurece el contexto de API contra cambio de sucursal", () => {
    expect(migration).toContain("create or replace function public.pos_scope_operativo()");
    expect(migration).toContain("public.pos_actor_sucursal()");
    expect(migration).toContain("s.id is distinct from public.pos_actor_sucursal()");
    expect(migration).toContain("SUCURSAL_NO_OPERATIVA");
  });
});
