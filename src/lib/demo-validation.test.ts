import { describe, expect, it } from "vitest";
import { normalizeDemoInput } from "@/lib/demo-validation";

const valid = {
  nombre: "Camila González",
  email: "CAMI@CAFE.CL",
  telefono: "+56 9 9999 9999",
  negocio: "Café QA",
  sucursal: "Casa matriz",
  ciudad: "Santiago",
  tipoNegocio: "Cafetería",
  mensaje: "Quiero probar la carta y el control de mesas.",
  aceptaPrivacidad: true,
  honeypot: "",
};

describe("validación de solicitud demo", () => {
  it("normaliza correo y conserva un WhatsApp utilizable", () => {
    const result = normalizeDemoInput(valid);
    expect(result.email).toBe("cami@cafe.cl");
    expect(result.telefono).toContain("+56");
  });

  it("rechaza etiquetas HTML en cualquier campo de texto", () => {
    expect(() => normalizeDemoInput({ ...valid, mensaje: "<script>alert(1)</script>" })).toThrow(
      "No se permiten etiquetas HTML",
    );
  });

  it("rechaza una identidad de contacto incompleta", () => {
    expect(() => normalizeDemoInput({ ...valid, email: "cafe.cl" })).toThrow("correo válido");
    expect(() => normalizeDemoInput({ ...valid, telefono: "123" })).toThrow("WhatsApp válido");
  });

  it("rechaza el honeypot y la aceptación ausente", () => {
    expect(() => normalizeDemoInput({ ...valid, honeypot: "bot" })).toThrow("No pudimos validar");
    expect(() => normalizeDemoInput({ ...valid, aceptaPrivacidad: false })).toThrow(
      "aceptar el uso",
    );
  });
});
