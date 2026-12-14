/**
 * Token del turno (Fase 1 · identidad real).
 *
 * El PIN ya no manda: al validarlo, la base emite un token con vencimiento y
 * guarda sólo su hash. Ese token viaja en cada llamada de dinero (`p_token`)
 * y en la cabecera `x-pos-token` para las lecturas protegidas.
 *
 * Este módulo no importa el cliente de Supabase a propósito: lo usa el propio
 * `client.ts` para inyectar la cabecera sin crear un ciclo de imports.
 */

import { describeDbError, isExpiredSession } from "@/lib/db-errors";

import { tenantKey } from "@/lib/tenant-storage";

const TOKEN_KEY = () => tenantKey("orderly-pos-token");

export interface PosToken {
  token: string;
  expiresAt: string;
}

export function getPosSession(): PosToken | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TOKEN_KEY());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PosToken;
    if (!parsed?.token) return null;
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
      window.localStorage.removeItem(TOKEN_KEY());
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getPosToken(): string | null {
  return getPosSession()?.token ?? null;
}

export function setPosToken(token: string, expiresAt: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY(), JSON.stringify({ token, expiresAt }));
}

export function clearPosToken() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY());
}

/**
 * ¿El error del servidor dice que el turno ya no vale?
 *
 * Ojo: el errcode 28000 lo usan TAMBIÉN el PIN incorrecto y el bloqueo por
 * intentos, así que mirar sólo el código expulsaba a gente por errores de
 * tecleo. La clasificación vive en `db-errors.ts` y sólo SESION_INVALIDA
 * cierra el turno.
 */
export function isSessionError(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  return isExpiredSession(error);
}

let ending = false;

/** Limpia la sesión local y devuelve al personal a la pantalla de ingreso. */
export function endPosSession(notice?: string) {
  // Un solo cierre: si tres llamadas fallan a la vez no se dispara tres veces
  // el salto al ingreso (eso dejaba la app parpadeando).
  if (ending) return;
  ending = true;
  // Import dinámico: `logs.ts` depende de este módulo (token), así que uno
  // estático crearía un ciclo.
  void import("@/lib/logs")
    .then(({ logSessionEvent, flushLogs }) => {
      logSessionEvent("turno_cerrado_por_servidor", { aviso: notice ?? null });
      return flushLogs(true);
    })
    .catch(() => undefined);
  clearPosToken();
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(tenantKey("orderly-staff-session"));
  if (window.location.pathname === "/ingreso") return;
  if (notice) {
    // Aviso visible antes del salto, para que el rebote no sea seco.
    void import("sonner").then(({ toast }) => toast.warning(notice)).catch(() => undefined);
    window.setTimeout(() => window.location.assign("/ingreso"), 1500);
    return;
  }
  window.location.assign("/ingreso");
}

/**
 * Lanza el error de Supabase con un mensaje entendible y, si el turno caducó,
 * avisa y devuelve al ingreso. Todo el dinero pasa por acá, así que ningún
 * texto crudo de Postgres llega al mostrador.
 */
export function failPos(error: { message: string; code?: string } | null) {
  if (!error) return;
  const info = describeDbError(error);
  if (info.kind === "sesion") {
    // Sin señal no se expulsa a nadie: el turno puede seguir vivo y el
    // servidor simplemente no contestó. Se avisa y se reintenta después.
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error("Sin conexión con el servidor. Vuelve a intentar en unos segundos.");
    }
    endPosSession(info.message);
    throw new Error(info.message);
  }
  throw new Error(info.message);
}
