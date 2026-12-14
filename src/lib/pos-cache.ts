/**
 * Caché local de la última foto del POS.
 *
 * Objetivo: que al abrir la app (o al volver de un bloqueo de pantalla) el
 * salón, la carta y el inventario se pinten al instante desde el navegador
 * mientras la red responde. Así el arranque se siente ligero y una caída
 * momentánea de conexión no deja la pantalla vacía.
 *
 * Reglas:
 * - Versionada: si cambia la forma de los datos, la caché vieja se descarta.
 * - Con vencimiento corto: sólo sirve para el primer pintado.
 * - A prueba de fallos: cualquier error de cuota o JSON se ignora en silencio.
 */

import { tenantKey } from "@/lib/tenant-storage";

const CACHE_KEY = () => tenantKey("orderly-pos-cache");
const CACHE_VERSION = 1;
/** Vida útil de la foto local (10 minutos). */
const CACHE_TTL_MS = 10 * 60 * 1000;
/** Vida útil cuando no hay internet: un turno completo. */
const OFFLINE_TTL_MS = 16 * 60 * 60 * 1000;

interface CacheEnvelope<T> {
  v: number;
  at: number;
  owner: string | null;
  data: T;
}

export function readPosCache<T>(owner: string | null): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY());
    if (!raw) return null;
    const env = JSON.parse(raw) as CacheEnvelope<T>;
    if (env.v !== CACHE_VERSION) return null;
    if (env.owner !== owner) return null;
    // Sin internet la foto vieja es mejor que una pantalla vacía: se acepta
    // hasta por un turno completo (16 h) para poder seguir operando.
    const ttl =
      typeof navigator !== "undefined" && !navigator.onLine ? OFFLINE_TTL_MS : CACHE_TTL_MS;
    if (Date.now() - env.at > ttl) return null;
    return env.data;
  } catch {
    return null;
  }
}

export function writePosCache<T>(owner: string | null, data: T) {
  if (typeof window === "undefined") return;
  try {
    const env: CacheEnvelope<T> = { v: CACHE_VERSION, at: Date.now(), owner, data };
    window.localStorage.setItem(CACHE_KEY(), JSON.stringify(env));
  } catch {
    // Cuota llena o modo privado: la app funciona igual sin caché.
    try {
      window.localStorage.removeItem(CACHE_KEY());
    } catch {
      /* nada más que hacer */
    }
  }
}

export function clearPosCache() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CACHE_KEY());
  } catch {
    /* ignorado */
  }
}
