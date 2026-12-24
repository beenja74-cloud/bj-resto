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
});
