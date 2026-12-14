import { describe, expect, it } from "vitest";
import { canApplyPaymentIntentStatus } from "@/lib/payment-intent-status";

describe("transiciones de intención de pago", () => {
  it("permite avanzar desde pendiente y repetir el mismo webhook", () => {
    expect(canApplyPaymentIntentStatus("pendiente", "aprobado")).toBe(true);
    expect(canApplyPaymentIntentStatus("pendiente", "rechazado")).toBe(true);
    expect(canApplyPaymentIntentStatus("aprobado", "aprobado")).toBe(true);
  });

  it("rechaza retrocesos o cambios después de un estado terminal", () => {
    for (const actual of ["aprobado", "rechazado", "anulado", "expirado"]) {
      expect(canApplyPaymentIntentStatus(actual, "pendiente")).toBe(false);
      expect(canApplyPaymentIntentStatus(actual, actual)).toBe(true);
      if (actual !== "aprobado")
        expect(canApplyPaymentIntentStatus(actual, "aprobado")).toBe(false);
    }
  });

  it("trata un estado ausente como pendiente", () => {
    expect(canApplyPaymentIntentStatus(null, "aprobado")).toBe(true);
  });
});
