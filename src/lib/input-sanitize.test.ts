import { describe, expect, it } from "vitest";
import { sanitizeTransportText, SENSITIVE_INPUT_LIMITS } from "@/lib/input-sanitize";

describe("sanitizeTransportText", () => {
  it("elimina controles sin canonizar el RUT", () => {
    expect(sanitizeTransportText(" 12.345.678-5\u0000 ", SENSITIVE_INPUT_LIMITS.rut)).toBe(
      " 12.345.678-5 ",
    );
  });

  it("limita longitud sin cambiar caracteres válidos para la RPC", () => {
    expect(sanitizeTransportText("12.345.678-K", 5)).toBe("12.34");
  });

  it("no decide si un PIN es válido", () => {
    expect(sanitizeTransportText("12ab", SENSITIVE_INPUT_LIMITS.pin)).toBe("12ab");
  });
});
