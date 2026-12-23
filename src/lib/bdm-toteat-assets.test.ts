import { describe, expect, it } from "vitest";
import { resolveBdmToteatImageUrl } from "./bdm-toteat-assets";

describe("resolveBdmToteatImageUrl", () => {
  it("convierte URLs de productos Toteat al WebP local por hash", () => {
    expect(
      resolveBdmToteatImageUrl(
        "https://storage.googleapis.com/idatadev.toteat.com/r/1156986149878341/1/fprods/3d504a6e59e06f54c9e23e8b3838ceb1.jpeg?cache=1",
      ),
    ).toBe("/assets/bdm-lounge/product-3d504a6e59e06f54c9e23e8b3838ceb1.webp");
  });

  it("normaliza rutas locales BDM con extensiones JPEG al WebP existente", () => {
    expect(
      resolveBdmToteatImageUrl("/assets/bdm-lounge/product-3d504a6e59e06f54c9e23e8b3838ceb1.jpeg"),
    ).toBe("/assets/bdm-lounge/product-3d504a6e59e06f54c9e23e8b3838ceb1.webp");
    expect(
      resolveBdmToteatImageUrl("/assets/bdm-lounge/product-93b64132ef37c782b9f0c08c00992d78.jpg"),
    ).toBe("/assets/bdm-lounge/product-93b64132ef37c782b9f0c08c00992d78.webp");
  });

  it("conserva una ruta local o una URL no Toteat", () => {
    expect(resolveBdmToteatImageUrl("/assets/bdm-lounge/product-demo.webp")).toBe(
      "/assets/bdm-lounge/product-demo.webp",
    );
    expect(resolveBdmToteatImageUrl("https://cdn.example.com/product.webp")).toBe(
      "https://cdn.example.com/product.webp",
    );
  });

  it("devuelve null para un valor vacío", () => {
    expect(resolveBdmToteatImageUrl("  ")).toBeNull();
    expect(resolveBdmToteatImageUrl(null)).toBeNull();
  });
});
