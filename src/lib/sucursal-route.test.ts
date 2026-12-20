import { describe, expect, it } from "vitest";
import { inheritsStoredBranch } from "./sucursal-route";

describe("branch context in shared URLs", () => {
  it("never appends a previous branch to public destinations", () => {
    for (const path of [
      "/",
      "/presentacion",
      "/demo",
      "/carta",
      "/carta/",
      "/c/manual-la-buchata",
      "/carta/manual-la-vara-steakbar",
      "/restaurante/manual-la-vara-steakbar",
      "/privacidad",
      "/terminos",
      "/agradecimientos",
      "/trabaja-con-nosotros",
      "/reset-password",
      "/no-existe",
    ]) {
      expect(inheritsStoredBranch(path), path).toBe(false);
    }
  });
  it("preserves branch context on work screens and entry screens", () => {
    for (const path of [
      "/ingreso",
      "/auth",
      "/acceso",
      "/caja",
      "/cocina-tv",
      "/inventario/",
      "/pedido/mesa-1",
    ]) {
      expect(inheritsStoredBranch(path), path).toBe(true);
    }
  });
  it("does not attach branch context to global management screens", () => {
    expect(inheritsStoredBranch("/equipo")).toBe(false);
    expect(inheritsStoredBranch("/saas")).toBe(false);
  });
});
