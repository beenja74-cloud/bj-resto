import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261220210000_staff_crud_tenant_identity.sql",
  "utf8",
);

describe("CRUD de personal por ID y tenant", () => {
  it("expone todas las mutaciones del CRUD por staff.id", () => {
    expect(migration).toContain("saas_staff_guardar(");
    expect(migration).toContain("saas_staff_pin(p_staff uuid");
    expect(migration).toContain("saas_staff_eliminar(p_staff uuid)");
    expect(migration).toContain("saas_staff_mover(p_staff uuid, p_sucursal uuid)");
    expect(migration).toContain("where s.id = p_staff");
  });

  it("limpia sesiones, intentos e índice privado de RUT antes de borrar", () => {
    expect(migration).toContain("delete from public.staff_sessions where staff_id = p_staff");
    expect(migration).toContain("delete from public.staff_login_attempts where staff_id = p_staff");
    expect(migration).toContain("delete from public.staff_rut_private where staff_id = p_staff");
    expect(migration).toContain("delete from public.staff where id = p_staff");
  });

  it("valida alcance de origen y destino y rechaza cruces de tenant", () => {
    expect(migration).toContain("perform public.saas_exige_sucursal(v_origen)");
    expect(migration).toContain("perform public.saas_exige_sucursal(p_sucursal)");
    expect(migration).toContain("PERSONAL_NO_PUEDE_CRUZAR_TENANT");
    expect(migration).toContain("v_tenant is distinct from v_destino_tenant");
  });

  it("mantiene la unicidad del RUT al mover y conserva el ID del empleado", () => {
    expect(migration).toContain("RUT_YA_ASIGNADO_EN_SUCURSAL");
    expect(migration).toContain("where staff_id = p_staff and sucursal_id = v_origen");
    expect(migration).toContain("values (p_staff, p_sucursal, v_rut_hmac)");
  });
});
