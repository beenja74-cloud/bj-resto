import { describe, expect, it } from "vitest";
import { isSafeRoute } from "@/lib/route-memory";

describe("isSafeRoute", () => {
  it("acepta rutas públicas y operativas conocidas", () => {
    expect(isSafeRoute("/presentacion")).toBe(true);
    expect(isSafeRoute("/retornodeinversion?utm_source=demo")).toBe(true);
    expect(isSafeRoute("/carta/bambu")).toBe(true);
    expect(isSafeRoute("/caja")).toBe(true);
  });

  it("rechaza autenticación, pedidos y rutas desconocidas", () => {
    expect(isSafeRoute("/entrar")).toBe(false);
    expect(isSafeRoute("/pedido/mesa-1")).toBe(false);
    expect(isSafeRoute("/ruta-inventada")).toBe(false);
  });
});
