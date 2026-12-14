/**
 * Trampas: todo fallo o intento sospechoso cae en un "bucket" de registros.
 *
 *  - bucket "fallidos": pedidos a la base/servidor que fallan (red, 5xx, 4xx
 *    de permisos), errores atrapados en pantallas críticas.
 *  - bucket "trampas": señuelos para intrusos (direcciones típicas de
 *    escaneo, campo invisible en formularios que sólo llena un bot).
 *
 * Todo viaja por el módulo único de logs (pos_log_batch). Se buscan en
 * /logs escribiendo "fallido:" o "trampa:". Con antirrebote para que un
 * fallo repetido no inunde el registro ni genere un bucle de envíos.
 */
import { logEvent } from "@/lib/logs";

const DEDUPE_MS = 30_000;
const seen = new Map<string, number>();

function once(key: string): boolean {
  const now = Date.now();
  const last = seen.get(key);
  if (last && now - last < DEDUPE_MS) return false;
  seen.set(key, now);
  if (seen.size > 200) {
    for (const [k, at] of seen) if (now - at > DEDUPE_MS) seen.delete(k);
  }
  return true;
}

/** Registra un fallo en el bucket "fallidos". Nunca lanza. */
export function logFailed(scope: string, error: unknown, meta?: Record<string, unknown>) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (!once(`f:${scope}:${message.slice(0, 120)}`)) return;
  logEvent({
    kind: "error",
    action: `fallido:${scope}`,
    level: "error",
    message: message.slice(0, 500),
    meta: { bucket: "fallidos", ...meta },
  });
}

/** Registra un intento sospechoso en el bucket "trampas". Nunca lanza. */
export function trapIntruder(trap: string, meta?: Record<string, unknown>) {
  const path = typeof window === "undefined" ? "" : window.location.pathname;
  if (!once(`t:${trap}:${path}`)) return;
  logEvent({
    kind: "sistema",
    action: `trampa:${trap}`,
    level: "warn",
    meta: { bucket: "trampas", ...meta },
  });
}

/** Direcciones que sólo visita un escáner o atacante. */
const BAIT =
  /(wp-admin|wp-login|xmlrpc|phpmyadmin|\.env|\.git|\.php|config\.json|\/admin\/login|\/cgi-bin|\/server-status|\.\.\/|<script)/i;

/** Clasifican actividad para poder separar ruido de operación normal. */
export const ATTEMPT_BLACKLIST = BAIT;
export const ATTEMPT_WHITELIST = [
  /^\/rest\/v1\//i,
  /^\/_serverFn\//i,
  /^\/(?:c|carta|restaurante)(?:\/|$)/i,
];
export type AttemptPolicy = "blacklist" | "whitelist" | "unclassified";

export function classifyAttempt(path: string): AttemptPolicy {
  if (ATTEMPT_BLACKLIST.test(path)) return "blacklist";
  if (ATTEMPT_WHITELIST.some((pattern) => pattern.test(path))) return "whitelist";
  return "unclassified";
}

export function isBaitPath(path: string): boolean {
  return ATTEMPT_BLACKLIST.test(path);
}

/** Pedidos que nunca se registran (evita el bucle: el log que falla se loguea). */
const SKIP = /pos_log_batch|\/auth\/v1\/token/;

let installed = false;

/**
 * Trampa de red: envuelve fetch y manda al bucket "fallidos" las respuestas
 * del servidor/base que fallan. No cambia la respuesta ni reintenta.
 */
export function installFetchTrap() {
  if (installed || typeof window === "undefined" || typeof window.fetch !== "function") return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const watched = (url.includes("/rest/v1/") || url.includes("/_serverFn/")) && !SKIP.test(url);
    const started = Date.now();
    try {
      const res = await original(input, init);
      if (watched && (res.status >= 500 || res.status === 401 || res.status === 403)) {
        const path = shortUrl(url);
        const policy = classifyAttempt(path);
        logFailed(`http_${res.status}`, `${init?.method ?? "GET"} ${path}`, {
          status: res.status,
          ms: Date.now() - started,
          policy,
          attempt: "failed",
        });
        if (policy === "blacklist") trapIntruder("red_blacklist", { status: res.status, path });
      }
      return res;
    } catch (e) {
      // Cancelaciones propias (cambio de pantalla) no son fallos.
      if (watched && !(e instanceof DOMException && e.name === "AbortError")) {
        const path = shortUrl(url);
        logFailed("red", e, {
          url: path,
          ms: Date.now() - started,
          policy: classifyAttempt(path),
          attempt: "failed",
        });
      }
      throw e;
    }
  };
}

function shortUrl(url: string): string {
  try {
    const u = new URL(url, window.location.origin);
    return u.pathname.slice(0, 120);
  } catch {
    return url.slice(0, 120);
  }
}
