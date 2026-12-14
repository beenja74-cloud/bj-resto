/**
 * PIN maestro de emergencia (sólo sin internet).
 *
 * Caso real: se cae la conexión y llega un garzón nuevo o un equipo que nunca
 * inició turno. `staff_login` vive en el servidor, así que no puede entrar y la
 * mesa se atiende en papel. Con este PIN se abre una sesión temporal, local y
 * **auditada**: queda registrada con equipo, hora y persona declarada, y hay
 * que reconciliarla (volver a ingresar con el PIN real) cuando vuelve la señal.
 *
 * Reglas de seguridad:
 * - El PIN se guarda hasheado (SHA-256 + sal del equipo), nunca en claro.
 * - Sólo sirve si de verdad no hay conexión; con internet manda el PIN normal.
 * - La sesión dura pocas horas y no otorga permisos de administrador.
 */

import { deviceId, deviceName } from "@/lib/device";
import { DEFAULT_VIEWS, type AppSession } from "@/lib/access";

const HASH_KEY = "orderly-emergency-hash";
const LOG_KEY = "orderly-emergency-log";
const SESSION_KEY = "orderly-emergency-session";

/** Duración de una sesión de emergencia: un turno corto. */
const TTL_MS = 8 * 60 * 60 * 1000;

export interface EmergencyEntry {
  at: string;
  device: string;
  deviceName: string;
  person: string;
  reconciled: boolean;
}

async function hash(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`orderly:${deviceId()}:${pin}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function hasEmergencyPin(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.localStorage.getItem(HASH_KEY));
}

/** Define (o cambia) el PIN de emergencia de ESTE equipo. */
export async function setEmergencyPin(pin: string): Promise<void> {
  const clean = pin.trim();
  if (!/^\d{6,8}$/.test(clean)) throw new Error("El PIN de emergencia debe tener 6 a 8 dígitos");
  window.localStorage.setItem(HASH_KEY, await hash(clean));
}

export function clearEmergencyPin() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(HASH_KEY);
}

export async function verifyEmergencyPin(pin: string): Promise<boolean> {
  const saved = typeof window === "undefined" ? null : window.localStorage.getItem(HASH_KEY);
  if (!saved) return false;
  return saved === (await hash(pin.trim()));
}

/* -------------------------------------------------------------- auditoría */

export function emergencyLog(): EmergencyEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOG_KEY);
    return raw ? (JSON.parse(raw) as EmergencyEntry[]) : [];
  } catch {
    return [];
  }
}

function writeLog(entries: EmergencyEntry[]) {
  window.localStorage.setItem(LOG_KEY, JSON.stringify(entries.slice(-50)));
}

/** Marca como reconciliadas las entradas pendientes (tras volver la señal). */
export function reconcileEmergencyLog() {
  if (typeof window === "undefined") return;
  writeLog(emergencyLog().map((e) => ({ ...e, reconciled: true })));
}

export function pendingEmergencyEntries(): EmergencyEntry[] {
  return emergencyLog().filter((e) => !e.reconciled);
}

/* ---------------------------------------------------------------- sesión */

interface StoredEmergency {
  session: AppSession;
  expiresAt: number;
}

export function readEmergencySession(): AppSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredEmergency;
    if (!parsed?.session || parsed.expiresAt <= Date.now()) {
      window.localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed.session;
  } catch {
    return null;
  }
}

export function clearEmergencySession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY);
}

/**
 * Abre la sesión temporal de emergencia y la deja anotada para el cierre.
 * `person` es el nombre que declara quien entra: sirve para reconciliar.
 */
export function openEmergencySession(person: string): AppSession {
  const name = person.trim() || "Turno de emergencia";
  const session: AppSession = {
    kind: "staff",
    id: `emergencia:${deviceId()}`,
    name: `${name} (emergencia)`,
    role: "garzon",
    views: DEFAULT_VIEWS.garzon,
  };
  window.localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({ session, expiresAt: Date.now() + TTL_MS } satisfies StoredEmergency),
  );
  writeLog([
    ...emergencyLog(),
    {
      at: new Date().toISOString(),
      device: deviceId(),
      deviceName: deviceName(),
      person: name,
      reconciled: false,
    },
  ]);
  return session;
}

/* ------------------------------------------------- vuelta de la conexión */

/**
 * ¿Hay ingresos de emergencia sin revisar?
 *
 * Con la conexión de vuelta, esos turnos abiertos con el PIN maestro tienen
 * que reconciliarse (cada persona vuelve a entrar con su PIN real y un
 * administrador revisa el registro) ANTES de seguir vendiendo. Si no, las
 * ventas quedan atribuidas a una sesión que nadie firmó.
 */
export function emergencyNeedsReconcile(): boolean {
  return pendingEmergencyEntries().length > 0;
}

export const EMERGENCY_RECONCILE_MSG =
  "Hay ingresos de emergencia sin revisar. Un administrador debe reconciliarlos en Admin → Ingresos de emergencia antes de seguir cobrando.";

/**
 * Cierra el turno de emergencia al recuperar la conexión.
 *
 * Invalida (rota) el token del turno guardado en el equipo y borra la sesión
 * temporal: con internet nadie sigue operando con el PIN maestro. Devuelve
 * `true` si había una sesión de emergencia que cerrar.
 */
export function closeEmergencyOnReconnect(): boolean {
  if (typeof window === "undefined") return false;
  if (!readEmergencySession()) return false;
  clearEmergencySession();
  // El token del turno deja de valer en este equipo: hay que volver a
  // ingresar con el PIN real, que es lo que permite reconciliar.
  window.localStorage.removeItem("orderly-pos-token");
  window.localStorage.removeItem("orderly-staff-session");
  return true;
}
