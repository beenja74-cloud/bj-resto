import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20260926000500_staff_rut_branch_login.sql"),
  "utf8",
);
const login =
  migration.split("create or replace function public.staff_login(")[1]?.split("\n$$;")[0] ?? "";
const privateTable =
  migration.split("create table if not exists public.staff_rut_private (")[1]?.split(");")[0] ?? "";

describe("contrato de ingreso de personal por RUT", () => {
  it("genera la clave en Vault y persiste sólo un HMAC, nunca el RUT legible", () => {
    expect(migration).toContain("vault.create_secret(");
    expect(migration).toContain("extensions.hmac(v_canonical, v_key, 'sha256')");
    expect(migration).toContain("create table if not exists public.staff_rut_private");
    expect(privateTable).not.toMatch(/\brut\s+text\b/i);
  });

  it("valida el dígito verificador y usa datos de la sucursal para derivar el local", () => {
    expect(migration).toContain("public.staff_rut_canonical(p_rut)");
    expect(migration).toContain("for v_i in reverse length(v_body)..1 loop");
    expect(migration).toContain(
      "create or replace function public.staff_rut_localizar(p_rut text)",
    );
    expect(migration).toContain("join public.saas_sucursales br on br.id = s.sucursal_id");
    expect(migration).toContain("returns table (sucursal_slug text, sucursal_nombre text)");
  });

  it("sólo emite sesión con RUT, PIN y sucursal coincidentes", () => {
    expect(migration).toContain("p_rut text,");
    expect(migration).toContain("p_pin text,");
    expect(migration).toContain("and r.rut_hmac = v_hash");
    expect(migration).toContain("and br.slug = v_slug");
    expect(migration).toContain("s.pin_hash = extensions.crypt(p_pin, s.pin_hash)");
    expect(migration).toContain(
      "revoke all on function public.staff_login(text, text, text) from public",
    );
    expect(migration).toContain(
      "grant execute on function public.staff_login(text, text, text) to anon, authenticated",
    );
  });

  it("persiste intentos fallidos y bloqueo devolviendo un error estructurado", () => {
    expect(login).toContain("error_code text");
    expect(login).toContain("error_code := 'PIN_INVALIDO';");
    expect(login).toContain("error_code := 'BLOQUEADO';");
    expect(login).toMatch(/insert into public\.staff_login_attempts[\s\S]*?return next;\s*return;/);
    expect(login).not.toMatch(/raise exception 'PIN_INVALIDO'/);
  });

  it("preserva la unicidad de PIN al crear empleados", () => {
    expect(migration).toContain("s.sucursal_id = p_sucursal");
    expect(migration).toContain("s.pin_hash = extensions.crypt(p_pin, s.pin_hash)");
    expect(migration).toContain(
      "grant execute on function public.saas_staff_crear(uuid, text, public.app_role, text, text, text[]) to authenticated, service_role",
    );
    expect(migration).toContain("notify pgrst, 'reload schema'");
  });

  it("oculta el valor del RUT en el listado, añade rate limits y blinda las tablas privadas", () => {
    expect(migration).toContain("rut_configurado boolean");
    expect(migration).toContain(
      "revoke all on public.staff_rut_private from public, anon, authenticated",
    );
    expect(migration).toContain(
      "revoke all on public.staff_identity_attempts from public, anon, authenticated",
    );
    expect(migration).toContain("staff_rut_private_deny_client");
    expect(migration).toContain("staff_identity_attempts_deny_client");
    expect(migration.match(/using \(false\) with check \(false\)/g)).toHaveLength(2);
    expect(migration).toContain("interval '15 minutes'");
    expect(migration).toContain("v_device_attempts >= 30");
    expect(migration).toContain("v_ip_fails >= 100");
  });
});
