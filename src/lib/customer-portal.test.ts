import { describe, expect, it } from "vitest";
import { customerOAuthRedirectUrl, sanitizeCustomerBranchSlug } from "@/lib/customer-portal";

describe("customer portal OAuth redirect", () => {
  it("keeps the callback on the configured origin and preserves a valid branch slug", () => {
    expect(customerOAuthRedirectUrl("https://app.example", "Bdm-Lounge")).toBe(
      "https://app.example/cliente?sucursal=bdm-lounge",
    );
  });

  it("never treats an arbitrary return URL as a branch slug", () => {
    expect(sanitizeCustomerBranchSlug("https://attacker.example/path")).toBeNull();
    expect(customerOAuthRedirectUrl("https://app.example", "//attacker.example")).toBe(
      "https://app.example/cliente",
    );
  });

  it("rejects empty, overlong, and malformed branch slugs", () => {
    expect(sanitizeCustomerBranchSlug(" ")).toBeNull();
    expect(sanitizeCustomerBranchSlug("a".repeat(81))).toBeNull();
    expect(sanitizeCustomerBranchSlug("-bad-slug-")).toBeNull();
    expect(sanitizeCustomerBranchSlug("valid-branch-1")).toBe("valid-branch-1");
  });
});
