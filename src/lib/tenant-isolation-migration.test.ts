import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261219032532_fix_premios_ambiguous_column.sql",
  "utf8",
);
const branchSelectionMigration = readFileSync(
  "supabase/migrations/20261219032936_pos_actor_sucursal_prefers_authorized_selection.sql",
  "utf8",
);

describe("migración de aislamiento de sucursal y RPC de premios", () => {
  it("no deja que el header por sí solo defina la sucursal del actor SaaS", () => {
    expect(migration).toContain("public.saas_puede_administrar_sucursal(v_sucursal, auth.uid())");
    expect(migration).toContain("public.saas_es_superadmin(auth.uid())");
    expect(migration).toContain("p_sucursal = public.pos_actor_sucursal()");
    expect(migration).not.toContain("p_sucursal = public.pos_sucursal_actual()");
  });

  it("mantiene la barrera restrictiva asociada al alcance validado", () => {
    expect(migration).toContain("and public.pos_pertenece_a_sucursal(p_sucursal_id)");
    expect(migration).not.toContain("has_role(auth.uid(), 'admin') then return true");
  });

  it("califica los campos de definición de premio en ambas RPC", () => {
    expect(migration).toContain("public.pos_premio_registrar(text,text,text,text,text,text)");
    expect(migration).toContain("public.pos_premio_solicitar(text,text,text,text,text)");
    expect(migration).toContain("d.activo, d.premio, d.descuento");
    expect(migration).toContain("as d(activo, premio, descuento)");
  });

  it("prioriza la sucursal seleccionada autorizada sin soltar el anclaje del token POS", () => {
    const tokenBranch = branchSelectionMigration.indexOf("public.pos_try_session");
    const requestedBranch = branchSelectionMigration.indexOf("public.pos_request_sucursal()");
    const defaultMembership = branchSelectionMigration.indexOf(
      "from public.saas_usuario_sucursal u",
    );

    expect(tokenBranch).toBeGreaterThanOrEqual(0);
    expect(requestedBranch).toBeGreaterThan(tokenBranch);
    expect(defaultMembership).toBeGreaterThan(requestedBranch);
    expect(branchSelectionMigration).toContain(
      "public.saas_puede_administrar_sucursal(v_sucursal, auth.uid())",
    );
    expect(branchSelectionMigration).toContain("public.saas_es_superadmin(auth.uid())");
  });
});
