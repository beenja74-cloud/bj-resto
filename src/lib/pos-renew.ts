/**
 * Renovación silenciosa del turno.
 *
 * Problema real: si el token del turno vence a mitad de un corte de internet,
 * la persona queda afuera y no puede volver a entrar (el PIN se valida en el
 * servidor). Solución: mientras haya conexión, el turno se estira solo bastante
 * antes de vencer, así el vencimiento nunca cae justo en medio del corte.
 *
 * `pos_renew_session()` (supabase/pos-offline.sql) deja el turno en 16 horas.
 */

import { supabase } from "@/integrations/supabase/client";
import { getPosSession, setPosToken } from "@/lib/pos-session";
import { isNetworkFailure, isOffline } from "@/lib/offline-queue";

/** Se renueva cuando faltan menos de 8 horas para el vencimiento. */
const RENEW_BEFORE_MS = 8 * 60 * 60 * 1000;
const CHECK_EVERY_MS = 5 * 60 * 1000;

let renewing = false;

/** Renueva el turno si está por vencer. Devuelve el nuevo vencimiento. */
export async function renewPosSessionIfNeeded(force = false): Promise<string | null> {
  if (renewing) return null;
  const current = getPosSession();
  if (!current) return null;
  if (isOffline()) return null;
  const left = new Date(current.expiresAt).getTime() - Date.now();
  if (!force && left > RENEW_BEFORE_MS) return null;

  renewing = true;
  try {
    const { data, error } = await supabase.rpc("pos_renew_session", { p_token: current.token });
    if (error) {
      // Sin red se reintenta después; un rechazo del servidor lo resuelve el
      // flujo normal de sesión (failPos) en la próxima llamada de dinero.
      return null;
    }
    const expiresAt = typeof data === "string" ? data : null;
    if (!expiresAt) return null;
    setPosToken(current.token, expiresAt);
    return expiresAt;
  } catch (e) {
    if (!isNetworkFailure(e)) return null;
    return null;
  } finally {
    renewing = false;
  }
}

/** Vigila el turno mientras la app está abierta. Devuelve la función de corte. */
export function startSessionRenewal(): () => void {
  if (typeof window === "undefined") return () => {};
  const tick = () => void renewPosSessionIfNeeded();
  tick();
  // También al volver a la pantalla: una tablet que estuvo dormida despierta
  // con el turno vigente en vez de rebotar al ingreso.
  const onVisible = () => {
    if (document.visibilityState === "visible") tick();
  };
  const timer = window.setInterval(tick, CHECK_EVERY_MS);
  window.addEventListener("online", tick);
  window.addEventListener("focus", tick);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("online", tick);
    window.removeEventListener("focus", tick);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
