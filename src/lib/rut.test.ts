import { describe, expect, it } from "vitest";
import { isValidRut, normalizeRut } from "@/lib/rut";

describe("RUT chileno para localización de garzones", () => {
  it("normaliza puntos, espacios y guion sin cambiar el identificador", () => {
    expect(normalizeRut("12.345.678-5")).toBe("12345678-5");
    expect(normalizeRut(" 12 345 678 5 ")).toBe("12345678-5");
  });

  it("acepta K como dígito verificador", () => {
    expect(normalizeRut("96.698.970-k")).toBe("96698970-K");
  });

  it("normaliza ceros iniciales del cuerpo", () => {
    expect(normalizeRut("01.234.567-4")).toBe("1234567-4");
  });

  it("rechaza dígito verificador incorrecto y entradas mal formadas", () => {
    expect(() => normalizeRut("12.345.678-9")).toThrow("RUT no es válido");
    expect(() => normalizeRut("12345678")).toThrow("RUT no es válido");
    expect(() => normalizeRut("0-0")).toThrow("RUT no es válido");
    expect(isValidRut("12.345.678-5")).toBe(true);
    expect(isValidRut("abc")).toBe(false);
  });
});
