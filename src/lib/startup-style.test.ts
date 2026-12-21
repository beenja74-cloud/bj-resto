import { describe, expect, it } from "vitest";
import { resolveStartupStyle } from "./startup-style";
import { variables } from "./marca";

describe("server startup styles", () => {
  it("uses the server's global style rather than the local fallback", () => {
    const style = resolveStartupStyle(
      { app_skin: "glass", modo: "dark", marca_acento: "#123456" },
      { app_skin: "spatial" },
    );
    expect(style.skin).toBe("glass");
    expect(style.modo).toBe("dark");
    expect(variables(style.marca, { oscuro: true })["--butter"]).toBe("#123456");
  });
  it("uses the installation style when the global style is unset", () => {
    expect(resolveStartupStyle(null, { app_skin: "spatial" }).skin).toBe("spatial");
  });
  it("resolves a stable fallback if settings are unavailable", () => {
    const style = resolveStartupStyle(null, null);
    expect(style.skin).toBe("neobrutal");
    expect(style.modo).toBe("light");
    expect(variables(style.marca, { oscuro: false })["--canvas"]).toBe("#f5f2e9");
  });
  it("ignores invalid saved values instead of breaking the page", () => {
    const style = resolveStartupStyle(
      { app_skin: "hack", modo: "x", marca_acento: "red;}body{" },
      null,
    );
    expect(style.skin).toBe("neobrutal");
    expect(style.modo).toBe("light");
    expect(variables(style.marca, { oscuro: false })["--butter"]).not.toContain(";");
  });
});
