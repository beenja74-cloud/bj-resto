/**
 * Módulo único de registros (logs) de la aplicación.
 *
 * TODA la recopilación pasa por acá: navegación entre pantallas, ingreso y
 * salida del personal, acciones de dinero, errores del navegador, cortes de
 * conexión y tiempo real de uso por dispositivo.
 *
 * Cómo funciona
 *  - Cada navegador recibe un `clientId` estable (localStorage) → dispositivo.
 *  - Cada pestaña recibe un `sessionId` (sessionStorage) → sesión de uso.
 *  - Los eventos se acumulan en memoria y se envían por lotes a la función
 *    `pos_log_batch`. El servidor decide IP, user agent e identidad del turno:
 *    el cliente nunca los declara por su cuenta.
 *  - El tiempo de uso se mide sólo con la pantalla visible (no cuenta la
 *    pestaña en segundo plano).
 */

import { supabase } from "@/integrations/supabase/client";
import { dbErrorMessage } from "@/lib/db-errors";
import { getPosToken } from "@/lib/pos-session";
import { installFetchTrap } from "@/lib/traps";

export type LogKind = "navegacion" | "sesion" | "accion" | "dinero" | "error" | "red" | "sistema";
export type LogLevel = "info" | "warn" | "error";

export interface LogInput {
  kind: LogKind;
  action: string;
  level?: LogLevel | undefined;
  path?: string | null | undefined;
  message?: string | null | undefined;
  durationMs?: number | null | undefined;
  meta?: Record<string, unknown> | undefined;
}

interface QueuedEvent {
  kind: LogKind;
  action: string;
  level: LogLevel;
  path: string | null;
  message: string | null;
  duration_ms: number | null;
  at: string;
  meta: Record<string, unknown>;
}

const CLIENT_KEY = "orderly-log-client";
const SESSION_KEY = "orderly-log-session";
const BUFFER_KEY = "orderly-log-buffer";
const FLUSH_MS = 8_000;
const MAX_QUEUE = 25;
/** Techo duro de la cola guardada: evita que un corte largo llene el equipo. */
const MAX_BUFFER = 400;
const MAX_BACKOFF_MS = 5 * 60_000;
const APP_VERSION = "bjresto";

let queue: QueuedEvent[] = [];
let activeMs = 0;
let visibleSince: number | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let sending = false;
let started = false;
let lastPath: { path: string; at: number } | null = null;
let failures = 0;
let nextAttemptAt = 0;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

/** Guarda la cola en el equipo: si se recarga o se cae la app, no se pierde. */
function persistBuffer() {
  if (typeof window === "undefined") return;
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      if (queue.length === 0 && activeMs < 1000) {
        window.localStorage.removeItem(BUFFER_KEY);
        return;
      }
      window.localStorage.setItem(
        BUFFER_KEY,
        JSON.stringify({ events: queue.slice(-MAX_BUFFER), activeMs }),
      );
    } catch {
      /* sin espacio: seguimos sólo en memoria */
    }
  }, 400);
}

function restoreBuffer() {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(BUFFER_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as { events?: QueuedEvent[]; activeMs?: number };
    if (Array.isArray(saved.events)) queue = [...saved.events.slice(-MAX_BUFFER), ...queue];
    if (typeof saved.activeMs === "number" && saved.activeMs > 0) activeMs += saved.activeMs;
  } catch {
    /* buffer corrupto: se descarta */
  }
}

function uuid(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`.padEnd(36, "0");
  }
}

/** Huella local del dispositivo/navegador. No identifica personas. */
export function getClientId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    let id = window.localStorage.getItem(CLIENT_KEY);
    if (!id) {
      id = uuid();
      window.localStorage.setItem(CLIENT_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/** Sesión de uso: una por pestaña abierta. */
export function getLogSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    let id = window.sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = uuid();
      window.sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

function deviceKind(): string {
  if (typeof window === "undefined") return "servidor";
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return "tablet";
  if (/mobi|android|iphone/.test(ua)) return "móvil";
  return "escritorio";
}

function devicePayload() {
  if (typeof window === "undefined") return {};
  return {
    user_agent: navigator.userAgent,
    platform: (navigator as Navigator & { platform?: string }).platform ?? null,
    language: navigator.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    screen: `${window.screen.width}x${window.screen.height} @${window.devicePixelRatio}x · ventana ${window.innerWidth}x${window.innerHeight}`,
    device_kind: deviceKind(),
    app_version: APP_VERSION,
  };
}

function safeText(value: unknown, max = 500): string | null {
  const text = value instanceof Error ? `${value.name}: ${value.message}` : String(value ?? "");
  return (
    text
      .replace(/(Bearer\s+)[^\s]+/gi, "$1[redacted]")
      .replace(/(token|password|pin|secret|authorization)[=:]\s*[^,;\s]+/gi, "$1=[redacted]")
      .slice(0, max) || null
  );
}

function safeMeta(meta: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!meta) return {};
  const blocked = /token|password|pin|secret|authorization|email|phone|address/i;
  return Object.fromEntries(
    Object.entries(meta)
      .filter(([key]) => !blocked.test(key))
      .map(([key, value]) => [key, typeof value === "string" ? safeText(value, 300) : value]),
  );
}

function tickActive() {
  if (visibleSince !== null) {
    activeMs += Date.now() - visibleSince;
    visibleSince = Date.now();
  }
}

/** Encola un evento. Nunca lanza: un log jamás debe romper una pantalla. */
export function logEvent(input: LogInput) {
  if (typeof window === "undefined") return;
  try {
    queue.push({
      kind: input.kind,
      action: input.action,
      level: input.level ?? "info",
      path: input.path ?? window.location.pathname,
      message: safeText(input.message),
      duration_ms:
        input.durationMs === null || input.durationMs === undefined
          ? null
          : Math.max(0, Math.round(input.durationMs)),
      at: new Date().toISOString(),
      meta: safeMeta(input.meta),
    });
    if (queue.length > MAX_BUFFER) queue = queue.slice(-MAX_BUFFER);
    persistBuffer();
    if (queue.length >= MAX_QUEUE) void flushLogs();
  } catch {
    /* noop */
  }
}

/** Atajos por tipo, para que el resto de la app no arme objetos a mano. */
export const logNav = (path: string, meta?: Record<string, unknown>) => {
  const now = Date.now();
  const previous = lastPath;
  lastPath = { path, at: now };
  if (previous?.path === path) return;
  logEvent({
    kind: "navegacion",
    action: "vista",
    path,
    ...(previous ? { durationMs: now - previous.at } : {}),
    meta: { ...(previous ? { desde: previous.path } : {}), ...meta },
  });
};

export const logSessionEvent = (action: string, meta?: Record<string, unknown>) =>
  logEvent({ kind: "sesion", action, meta });

export const logAction = (action: string, meta?: Record<string, unknown>) =>
  logEvent({ kind: "accion", action, meta });

export const logMoney = (action: string, meta?: Record<string, unknown>) =>
  logEvent({ kind: "dinero", action, meta });

export const logError = (action: string, error: unknown, meta?: Record<string, unknown>) =>
  logEvent({
    kind: "error",
    action,
    level: "error",
    message: safeText(error),
    meta: {
      ...(error instanceof Error && error.stack ? { stack: safeText(error.stack, 1500) } : {}),
      ...safeMeta(meta),
    },
  });

/**
 * Envía lo acumulado. Silencioso ante fallos: se reintenta más tarde, con
 * espera creciente para no castigar al servidor ni al equipo cuando no hay
 * señal. Los registros JAMÁS cierran el turno ni rompen una pantalla.
 */
export async function flushLogs(force = false): Promise<void> {
  if (typeof window === "undefined" || sending) return;
  if (!force && Date.now() < nextAttemptAt) return;
  tickActive();
  const clientId = getClientId();
  const sessionId = getLogSessionId();
  if (!clientId || !sessionId) return;
  const events = queue;
  const ms = activeMs;
  if (events.length === 0 && ms < 1000) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    persistBuffer();
    return;
  }
  queue = [];
  activeMs = 0;
  sending = true;
  try {
    const { error } = await supabase.rpc("pos_log_batch", {
      p_client_id: clientId,
      p_session_id: sessionId,
      p_events: events,
      p_device: devicePayload(),
      p_active_ms: ms,
      p_token: getPosToken(),
    });
    if (error) throw error;
    failures = 0;
    nextAttemptAt = 0;
    persistBuffer();
  } catch {
    // Devuelve los eventos a la cola (acotada) para el siguiente intento.
    queue = [...events, ...queue].slice(-MAX_BUFFER);
    activeMs += ms;
    failures += 1;
    nextAttemptAt = Date.now() + Math.min(MAX_BACKOFF_MS, FLUSH_MS * 2 ** Math.min(failures, 6));
    persistBuffer();
  } finally {
    sending = false;
  }
}

/**
 * Arranca la recopilación: latido de tiempo de uso, errores no capturados,
 * estado de la conexión y envío por lotes. Devuelve la función de limpieza.
 */
export function startLogging(): () => void {
  if (typeof window === "undefined" || started) return () => undefined;
  started = true;
  visibleSince = document.visibilityState === "visible" ? Date.now() : null;
  // Recupera lo que quedó sin enviar en la sesión anterior (recarga o caída).
  restoreBuffer();
  installFetchTrap();

  logEvent({
    kind: "sistema",
    action: "app_abierta",
    meta: { referrer: document.referrer || null, ...devicePayload() },
  });

  const onVisibility = () => {
    if (document.visibilityState === "visible") {
      visibleSince = Date.now();
      logEvent({ kind: "sistema", action: "pantalla_visible" });
      void flushLogs(true);
    } else {
      tickActive();
      visibleSince = null;
      logEvent({ kind: "sistema", action: "pantalla_oculta" });
      void flushLogs(true);
    }
  };
  const onError = (event: ErrorEvent) =>
    logError("error_navegador", event.error ?? event.message, { origen: event.filename ?? null });
  const onRejection = (event: PromiseRejectionEvent) => logError("promesa_rechazada", event.reason);
  const onOffline = () => logEvent({ kind: "red", action: "sin_conexion", level: "warn" });
  const onOnline = () => {
    logEvent({ kind: "red", action: "conexion_recuperada" });
    // Al volver la señal se reintenta de inmediato, sin esperar la espera larga.
    failures = 0;
    nextAttemptAt = 0;
    void flushLogs(true);
  };
  const onHide = () => {
    tickActive();
    persistBuffer();
    void flushLogs(true);
  };

  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  window.addEventListener("offline", onOffline);
  window.addEventListener("online", onOnline);
  window.addEventListener("pagehide", onHide);

  timer = setInterval(() => void flushLogs(), FLUSH_MS);

  return () => {
    started = false;
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    window.removeEventListener("offline", onOffline);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("pagehide", onHide);
    if (timer) clearInterval(timer);
    timer = null;
    void flushLogs();
  };
}

/* ------------------------------------------------------------------ lectura */

export interface LogRow {
  id: number;
  createdAt: string;
  clientId: string | null;
  sessionId: string | null;
  staffId: string | null;
  staffName: string | null;
  staffRole: string | null;
  kind: string;
  action: string;
  level: string;
  path: string | null;
  message: string | null;
  durationMs: number | null;
  ip: string | null;
  userAgent: string | null;
  meta: Record<string, unknown>;
}

export interface LogSessionRow {
  id: string;
  clientId: string;
  staffId: string | null;
  staffName: string | null;
  staffRole: string | null;
  ip: string | null;
  userAgent: string | null;
  startedAt: string;
  lastSeenAt: string;
  activeMs: number;
  eventsCount: number;
  lastPath: string | null;
  deviceKind: string | null;
  platform: string | null;
  screen: string | null;
  timezone: string | null;
}

export interface LogDeviceRow {
  clientId: string;
  label: string | null;
  userAgent: string | null;
  platform: string | null;
  language: string | null;
  timezone: string | null;
  screen: string | null;
  deviceKind: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  lastIp: string | null;
  lastStaffName: string | null;
  totalActiveMs: number;
  sessionsCount: number;
}

/* eslint-disable @typescript-eslint/no-explicit-any */

export async function fetchLogs(filters: {
  from: string;
  to: string;
  kind?: string | null;
  clientId?: string | null;
  staffId?: string | null;
  search?: string | null;
  limit?: number;
}): Promise<LogRow[]> {
  const { data, error } = await supabase.rpc("admin_logs", {
    p_from: filters.from,
    p_to: filters.to,
    p_kind: filters.kind ?? null,
    p_client_id: filters.clientId ?? null,
    p_staff_id: filters.staffId ?? null,
    p_search: filters.search ?? null,
    p_limit: filters.limit ?? 300,
    p_token: getPosToken(),
  });
  if (error) throw new Error(dbErrorMessage(error));
  return ((data ?? []) as any[]).map((r) => ({
    id: Number(r.id),
    createdAt: r.created_at,
    clientId: r.client_id ?? null,
    sessionId: r.session_id ?? null,
    staffId: r.staff_id ?? null,
    staffName: r.staff_name ?? null,
    staffRole: r.staff_role ?? null,
    kind: r.kind,
    action: r.action,
    level: r.level ?? "info",
    path: r.path ?? null,
    message: r.message ?? null,
    durationMs:
      r.duration_ms === null || r.duration_ms === undefined ? null : Number(r.duration_ms),
    ip: r.ip ?? null,
    userAgent: r.user_agent ?? null,
    meta: (r.meta ?? {}) as Record<string, unknown>,
  }));
}

export async function fetchLogSessions(filters: {
  from: string;
  to: string;
  clientId?: string | null;
  limit?: number;
}): Promise<LogSessionRow[]> {
  const { data, error } = await supabase.rpc("admin_log_sessions", {
    p_from: filters.from,
    p_to: filters.to,
    p_client_id: filters.clientId ?? null,
    p_limit: filters.limit ?? 200,
    p_token: getPosToken(),
  });
  if (error) throw new Error(dbErrorMessage(error));
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id,
    clientId: r.client_id,
    staffId: r.staff_id ?? null,
    staffName: r.staff_name ?? null,
    staffRole: r.staff_role ?? null,
    ip: r.ip ?? null,
    userAgent: r.user_agent ?? null,
    startedAt: r.started_at,
    lastSeenAt: r.last_seen_at,
    activeMs: Number(r.active_ms ?? 0),
    eventsCount: Number(r.events_count ?? 0),
    lastPath: r.last_path ?? null,
    deviceKind: r.device_kind ?? null,
    platform: r.platform ?? null,
    screen: r.screen ?? null,
    timezone: r.timezone ?? null,
  }));
}

export async function fetchLogDevices(limit = 200): Promise<LogDeviceRow[]> {
  const { data, error } = await supabase.rpc("admin_log_devices", {
    p_limit: limit,
    p_token: getPosToken(),
  });
  if (error) throw new Error(dbErrorMessage(error));
  return ((data ?? []) as any[]).map((r) => ({
    clientId: r.client_id,
    label: r.label ?? null,
    userAgent: r.user_agent ?? null,
    platform: r.platform ?? null,
    language: r.language ?? null,
    timezone: r.timezone ?? null,
    screen: r.screen ?? null,
    deviceKind: r.device_kind ?? null,
    firstSeenAt: r.first_seen_at,
    lastSeenAt: r.last_seen_at,
    lastIp: r.last_ip ?? null,
    lastStaffName: r.last_staff_name ?? null,
    totalActiveMs: Number(r.total_active_ms ?? 0),
    sessionsCount: Number(r.sessions_count ?? 0),
  }));
}

export async function purgeLogs(days: number): Promise<number> {
  const { data, error } = await supabase.rpc("admin_log_purge", {
    p_days: days,
    p_token: getPosToken(),
  });
  if (error) throw new Error(dbErrorMessage(error));
  return Number(data ?? 0);
}

/* ------------------------------------------------------------------ formato */

/** "2 h 14 min" / "3 min 20 s" / "12 s" */
export function durationLabel(ms: number | null | undefined): string {
  const total = Math.max(0, Math.round((ms ?? 0) / 1000));
  if (total < 60) return `${total} s`;
  const min = Math.floor(total / 60);
  const sec = total % 60;
  if (min < 60) return sec ? `${min} min ${sec} s` : `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h ${min % 60} min`;
}

export function logDateTime(value: string): string {
  return new Date(value).toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/** Resumen legible del navegador a partir del user agent. */
export function browserLabel(ua: string | null): string {
  if (!ua) return "—";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : /Firefox\//.test(ua)
            ? "Firefox"
            : "Otro";
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad|iOS/.test(ua)
      ? "iOS"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "—";
  return `${browser} · ${os}`;
}

export const LOG_KINDS: { key: LogKind; label: string }[] = [
  { key: "navegacion", label: "Navegación" },
  { key: "sesion", label: "Sesiones" },
  { key: "accion", label: "Acciones" },
  { key: "dinero", label: "Dinero" },
  { key: "error", label: "Errores" },
  { key: "red", label: "Conexión" },
  { key: "sistema", label: "Sistema" },
];
