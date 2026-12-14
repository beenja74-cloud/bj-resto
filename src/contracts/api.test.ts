import { describe, expect, it } from "vitest";

import { jsonBodyTooLarge, terminalChargeSchema } from "@/contracts/api";

describe("terminalChargeSchema", () => {
  it("acepta un cobro válido", () => {
    const result = terminalChargeSchema.safeParse({
      provider: "mercadopago",
      deviceId: "point-01",
      amount: 12990,
      reference: "Mesa 4",
      clientKey: "turno-2026-09-25-001",
    });
    expect(result.success).toBe(true);
  });

  it("rechaza proveedor, monto o identificador inválidos", () => {
    const result = terminalChargeSchema.safeParse({
      provider: "otro",
      deviceId: "",
      amount: -1,
    });
    expect(result.success).toBe(false);
  });
});

describe("jsonBodyTooLarge", () => {
  it("rechaza por content-length sin leer el body", () => {
    const request = new Request("https://example.test", {
      headers: { "content-length": "200" },
    });
    expect(jsonBodyTooLarge(request, 100)).toBe(true);
    expect(jsonBodyTooLarge(request, 300)).toBe(false);
  });
});
