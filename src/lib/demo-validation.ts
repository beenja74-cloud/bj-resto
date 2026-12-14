import type { DemoSolicitudInput } from "@/lib/demo";

const EMAIL = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/;
const TAG = /<[^>]*>/;

const LIMITS = {
  nombre: 160,
  email: 254,
  telefono: 60,
  negocio: 160,
  sucursal: 120,
  ciudad: 120,
  tipoNegocio: 80,
  mensaje: 1000,
} as const;

function text(value: string | null | undefined, max: number): string {
  const normalized = Array.from(value ?? "")
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("")
    .trim();
  if (normalized.length > max) throw new Error("Revisa la longitud de los datos ingresados.");
  if (TAG.test(normalized)) throw new Error("No se permiten etiquetas HTML en el formulario.");
  return normalized;
}

export function normalizeDemoInput(input: DemoSolicitudInput): DemoSolicitudInput {
  const nombre = text(input.nombre, LIMITS.nombre);
  const email = text(input.email, LIMITS.email).toLowerCase();
  const telefono = text(input.telefono, LIMITS.telefono);
  const negocio = text(input.negocio, LIMITS.negocio);
  const sucursal = text(input.sucursal ?? "Casa matriz", LIMITS.sucursal) || "Casa matriz";
  const ciudad = text(input.ciudad, LIMITS.ciudad);
  const tipoNegocio = text(input.tipoNegocio, LIMITS.tipoNegocio);
  const mensaje = text(input.mensaje, LIMITS.mensaje);
  const honeypot = text(input.honeypot, 120);
  const digits = telefono.replace(/\D/g, "");

  if (nombre.length < 2) throw new Error("Escribe tu nombre.");
  if (!EMAIL.test(email)) throw new Error("Escribe un correo válido.");
  if (negocio.length < 2) throw new Error("Escribe el nombre de tu restaurante.");
  if (digits.length < 8 || digits.length > 15) {
    throw new Error("Escribe un WhatsApp válido con código de país.");
  }
  if (!input.aceptaPrivacidad)
    throw new Error("Debes aceptar el uso de tus datos para contactarte.");
  if (honeypot) throw new Error("No pudimos validar la solicitud.");

  return {
    nombre,
    email,
    telefono,
    negocio,
    sucursal,
    ciudad,
    tipoNegocio,
    mensaje,
    aceptaPrivacidad: true,
    honeypot: "",
  };
}
