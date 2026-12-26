import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  customerAuthStorageKey,
  customerOAuthRedirectUrl,
  sanitizeCustomerBranchSlug,
} from "@/lib/customer-portal";

describe("customer portal OAuth redirect", () => {
  it("keeps the callback on the configured origin and preserves a valid branch slug", () => {
    expect(customerOAuthRedirectUrl("https://app.example", "Bdm-Lounge")).toBe(
      "https://app.example/cliente?sucursal=bdm-lounge",
    );
  });

  it("never treats an arbitrary return URL as a branch slug", () => {
    expect(sanitizeCustomerBranchSlug("https://attacker.example/path")).toBeNull();
    expect(() => customerOAuthRedirectUrl("https://app.example", "//attacker.example")).toThrow(
      "El enlace del restaurante no es válido.",
    );
  });

  it("rejects empty, overlong, and malformed branch slugs", () => {
    expect(sanitizeCustomerBranchSlug(" ")).toBeNull();
    expect(sanitizeCustomerBranchSlug("a".repeat(101))).toBeNull();
    expect(sanitizeCustomerBranchSlug("-bad-slug-")).toBeNull();
    expect(sanitizeCustomerBranchSlug("valid-branch-1")).toBe("valid-branch-1");
    expect(sanitizeCustomerBranchSlug("cafe_centro")).toBe("cafe_centro");
  });

  it("uses a different persisted auth session for each branch slug", () => {
    expect(customerAuthStorageKey("bdm-lounge")).not.toBe(customerAuthStorageKey("cafe-centro"));
    expect(customerAuthStorageKey("bdm-lounge")).toBe("bjresto-customer-auth:bdm-lounge");
  });

  it("keeps the tenant slug in the OAuth callback after sanitizing it", () => {
    expect(customerOAuthRedirectUrl("https://app.example", "CAFE-CENTRO")).toBe(
      "https://app.example/cliente?sucursal=cafe-centro",
    );
  });

  it("requires explicit loyalty consent and scopes public registration to an enabled branch", () => {
    const migration = readFileSync(
      "supabase/migrations/20261226014255_scope_public_customer_registration.sql",
      "utf8",
    );
    const registrationForm = readFileSync("src/components/public/ClienteClubRegistro.tsx", "utf8");

    expect(migration).toContain(
      "drop function if exists public.pos_cliente_registro_publico(text, text, text, text, boolean, boolean)",
    );
    expect(migration).toContain("p_consentimiento_fidelidad is distinct from true");
    expect(migration).toContain("s.portal_cliente_habilitado is true");
    expect(migration).toContain("coalesce(s.archivada, false) is false");
    expect(migration).toContain("coalesce(r.archivada, false) is false");
    expect(migration).toContain("if v_email = '' or length(v_email) > 120");
    expect(migration).toContain("on conflict (sucursal_id, telefono)");
    expect(migration).toContain("where cliente_actual.tenant_id = excluded.tenant_id");
    expect(registrationForm).toContain(
      'p_consentimiento_fidelidad: form.get("consentimiento-datos") === "on"',
    );
  });

  it("links only one branch-local profile through a confirmed Google email", () => {
    const sql = readFileSync(
      "supabase/migrations/20261224060000_customer_branch_portal.sql",
      "utf8",
    );
    expect(sql).toContain("customer_branch_portal_link_google_email(text, boolean)");
    expect(sql).toContain("v_user.email_confirmed_at is null");
    expect(sql).toContain("v_user.raw_app_meta_data->>'provider'");
    expect(sql).toContain("CUSTOMER_EMAIL_AMBIGUOUS");
    expect(sql).toContain("CUSTOMER_PROFILE_NOT_FOUND");
    expect(sql).toContain("lower(btrim(coalesce(c.email, ''))) = v_email");
    expect(sql).toContain("from public.carta_theme t");
    expect(sql).toContain("t.sucursal_id = v_sucursal");
    expect(sql).toContain("from public.pos_cliente_visitas v");
    expect(sql).toContain("v.cliente_id = v_cliente");
    expect(sql).toContain("v.sucursal_id = v_sucursal");
    expect(sql).not.toContain("public.pos_cliente_visitas_listar(");
    expect(sql).toContain(
      "revoke all on function public.pos_cliente_tarjeta_publica(text, text) from public, anon, authenticated",
    );
    expect(sql).not.toContain("pos_cliente_tel(");
    expect(sql).not.toContain("VERIFIED_PHONE_REQUIRED");
    expect(sql).not.toContain("customer_branch_portal_link_verified_phone");
  });
});
