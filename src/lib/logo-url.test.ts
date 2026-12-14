import { describe, expect, it } from "vitest";
import { logoDeCarta, normalizeLogoUrl } from "@/lib/logo-url";

describe("logos de carta por sucursal", () => {
  it("prioriza el logo de la sucursal sobre el respaldo global", () => {
    expect(
      logoDeCarta("https://cdn.example.com/local.png", "https://cdn.example.com/global.png"),
    ).toBe("https://cdn.example.com/local.png");
  });

  it("al borrar el logo local sólo usa el respaldo global", () => {
    expect(logoDeCarta("", "https://cdn.example.com/global.png")).toBe(
      "https://cdn.example.com/global.png",
    );
    expect(logoDeCarta(null, null)).toBe("");
  });

  it("no permite esquemas ejecutables", () => {
    expect(normalizeLogoUrl("javascript:alert(1)")).toBe("");
    expect(normalizeLogoUrl("data:image/svg+xml,<svg></svg>")).toBe("");
    expect(normalizeLogoUrl("/manus-storage/logo.png")).toBe("/manus-storage/logo.png");
  });
});
