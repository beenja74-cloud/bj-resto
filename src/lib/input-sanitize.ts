/**
 * Sanitización de transporte/UI, no validación de negocio.
 *
 * Sólo elimina caracteres de control y limita el tamaño del payload antes de
 * enviarlo por HTTPS. RUT, PIN, unicidad, permisos y relaciones se validan
 * exclusivamente en las RPC de PostgreSQL antes de leer o escribir datos.
 */
export function sanitizeTransportText(value: string, maxLength: number): string {
  return Array.from(value ?? "")
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("")
    .slice(0, maxLength);
}

export const SENSITIVE_INPUT_LIMITS = {
  rut: 32,
  pin: 8,
  name: 160,
} as const;
