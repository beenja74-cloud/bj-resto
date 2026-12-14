/**
 * Identidad del dispositivo (tablet, caja, teléfono).
 *
 * Sirve para dos cosas concretas:
 * - Saber qué equipo dejó trabajo en la cola offline (auditoría del cierre).
 * - Marcar "mesa en edición por este equipo" cuando no hay internet y dos
 *   garzones podrían estar tocando la misma mesa desde tablets distintas.
 */

const ID_KEY = "orderly-device-id";
const NAME_KEY = "orderly-device-name";

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function deviceId(): string {
  if (typeof window === "undefined") return "servidor";
  let id = window.localStorage.getItem(ID_KEY);
  if (!id) {
    id = randomId();
    window.localStorage.setItem(ID_KEY, id);
  }
  return id;
}

/** Nombre corto y legible del equipo, editable desde la app. */
export function deviceName(): string {
  if (typeof window === "undefined") return "Servidor";
  const saved = window.localStorage.getItem(NAME_KEY);
  if (saved) return saved;
  return `Equipo ${deviceId().slice(0, 4).toUpperCase()}`;
}

export function setDeviceName(name: string) {
  if (typeof window === "undefined") return;
  const clean = name.trim();
  if (clean) window.localStorage.setItem(NAME_KEY, clean);
  else window.localStorage.removeItem(NAME_KEY);
}
