import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261213034651_staff_scheduling_tips_reservation_notices.sql",
  "utf8",
);

describe("contratos de turnos, períodos de propina y alertas de reserva", () => {
  it("fuerza contexto de sucursal coincidente y verifica tenant/sucursal de la sesión de personal", () => {
    expect(migration).toContain("v_header_slug<>p_slug");
    expect(migration).toContain(
      "v_staff.sucursal_id<>v_branch.id or v_staff.tenant_id<>v_branch.restaurante_id",
    );
  });

  it("limita escritura, repetición y borrado de turnos a jefatura autenticada", () => {
    expect(migration).toContain("staff_feature_context(p_token,p_slug,true)");
    expect(migration).toContain("staff_weekly_shift_save");
    expect(migration).toContain("staff_weekly_shift_delete");
    expect(migration).toContain("staff_weekly_shift_repeat");
    expect(migration).toContain(
      "s.sucursal_id=c.sucursal_id and s.tenant_id=c.tenant_id and s.active and s.role='garzon'",
    );
  });

  it("separa agenda visible para jefatura del calendario privado de cada garzón", () => {
    expect(migration).toContain("if c.staff_role='admin' then");
    expect(migration).toContain("sh.staff_id=c.staff_id");
    expect(migration).toContain("sh.tenant_id=c.tenant_id");
  });

  it("permite consultar propinas propias y exige alcance de sucursal/tenant para historial de equipo", () => {
    expect(migration).toContain("if c.staff_role='admin' then v_staff:=p_staff_id");
    expect(migration).toContain("v_staff:=c.staff_id");
    expect(migration).toContain("s.sucursal_id=c.sucursal_id and s.tenant_id=c.tenant_id");
    expect(migration).toContain("p.tenant_id=c.tenant_id");
    expect(migration).toContain("p.waiter_id=v_staff");
  });

  it("mantiene tablas internas fuera del acceso directo REST y protege las RPC de lectura/escritura", () => {
    for (const table of ["staff_weekly_shifts", "staff_tip_settings", "local_reserva_alertas"]) {
      expect(migration).toContain(`revoke all on public.${table} from public,anon,authenticated`);
      expect(migration).toContain(`alter table public.${table} enable row level security`);
    }
    expect(migration).toContain(
      "revoke all on function public.local_reservation_alerts(text,text) from public",
    );
  });

  it("crea una alerta por solicitud nueva y deduplica las alertas persistentes", () => {
    expect(migration).toContain("after insert on public.local_reservas");
    expect(migration).toContain("on conflict(reserva_id) do nothing");
    expect(migration).toContain("local_reservation_alert_read");
  });
});
