/**
 * Motor de manejo de errores de flujos y vistas.
 *
 * Toda falla que vive el personal pasa por acá y queda en la bitácora única
 * (`pos_log_batch`) con el flujo, el paso, la vista y una categoría. El
 * servidor agrega por su cuenta la sucursal, la persona y el rol del turno:
 * el navegador nunca los declara. Así /logs y el panel SaaS pueden mostrar
 * qué falla, en qué pantalla y a qué rol o usuario de cada sucursal.
 *
 * Tres entradas:
 *  - Flujos: `wrapStoreActions` envuelve cada acción de los stores (POS, caja,
 *    finanzas, terminales). Si una acción falla, se registra como
 *    `flujo:<store>.<accion>` y el error sigue su camino sin cambios.
 *  - Vistas: `reportViewError` lo usa `ViewErrorBoundary` cuando una pantalla
 *    se cae, como `vista:<vista>`.
 *  - Avisos: `installToastTrap` registra cada `toast.error` que ve el usuario
 *    como `aviso:<vista>`, aunque la pantalla no use un store.
 *
 * Nunca lanza ni cambia el comportamiento de la app: sólo observa.
 */
import { toast } from "sonner";
import { VIEWS, type ViewKey } from "@/lib/access";
import { logEvent } from "@/lib/logs";

export type ErrorCategory =
  "sin_conexion" | "permiso" | "validacion" | "conflicto" | "servidor" | "pantalla" | "desconocido";

export const ERROR_CATEGORY_LABEL: Record<ErrorCategory, string> = {
  sin_conexion: "Sin conexión",
  permiso: "Permiso",
  validacion: "Dato inválido",
  conflicto: "Conflicto",
  servidor: "Servidor",
  pantalla: "Pantalla caída",
  desconocido: "Otro",
};

const DEDUPE_MS = 30_000;
const seen = new Map<string, number>();
const reported = new WeakSet<object>();

function textOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const e = error as { message?: unknown; details?: unknown; hint?: unknown };
    const parts = [e.message, e.details, e.hint].filter((p) => typeof p === "string" && p);
    if (parts.length) return parts.join(" · ");
    try {
      return JSON.stringify(error).slice(0, 300);
    } catch {
      return "Error sin detalle";
    }
  }
  return String(error);
}

function codeOf(error: unknown): string {
  if (error && typeof error === "object") {
    const e = error as { code?: unknown; status?: unknown };
    if (typeof e.code === "string") return e.code;
    if (typeof e.status === "number") return String(e.status);
  }
  return "";
}

/** Clasifica un error en una categoría estable, útil para agrupar en paneles. */
export function classifyError(error: unknown): ErrorCategory {
  const msg = textOf(error).toLowerCase();
  const code = codeOf(error);
  if (
    /failed to fetch|networkerror|load failed|fetch failed|network request failed|err_internet|offline|sin conexi[oó]n|sin internet/.test(
      msg,
    )
  )
    return "sin_conexion";
  if (
    code === "42501" ||
    code === "401" ||
    code === "403" ||
    /permiso_denegado|permission denied|row-level security|not authorized|no autorizad|sin permiso|jwt expired/.test(
      msg,
    )
  )
    return "permiso";
  if (
    code === "23505" ||
    code === "409" ||
    code === "40001" ||
    /duplicate key|duplicad|ya existe|conflict|conflicto/.test(msg)
  )
    return "conflicto";
  if (
    /^22/.test(code) ||
    code === "23502" ||
    code === "23503" ||
    code === "23514" ||
    code === "400" ||
    code === "422" ||
    /invalid input|violates check|not-null|inv[aá]lid|requerid|obligatori|debe |falta /.test(msg)
  )
    return "validacion";
  if (
    /^5\d\d$/.test(code) ||
    /^PGRST/.test(code) ||
    /timeout|tiempo de espera|internal server|statement timeout|servidor/.test(msg)
  )
    return "servidor";
  return "desconocido";
}

/** Vista del POS que corresponde a la ruta actual (o la ruta si no es una vista). */
export function currentView(pathname?: string): string {
  const path =
    pathname ?? (typeof window === "undefined" ? "" : window.location.pathname.replace(/\/+$/, ""));
  const match = VIEWS.find((v) => path === v.to || path.startsWith(`${v.to}/`));
  return match?.key ?? (path || "/");
}

/** Nombre legible de una vista o ruta para los paneles. */
export function viewLabel(view: string): string {
  return VIEWS.find((v) => v.key === (view as ViewKey))?.label ?? view;
}

function once(key: string): boolean {
  const now = Date.now();
  const last = seen.get(key);
  if (last && now - last < DEDUPE_MS) return false;
  seen.set(key, now);
  if (seen.size > 300) {
    for (const [k, at] of seen) if (now - at > DEDUPE_MS) seen.delete(k);
  }
  return true;
}

function fingerprint(scope: string, message: string): string {
  return `${scope}|${message
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "#")
    .replace(/\d+/g, "#")
    .slice(0, 160)}`;
}

export interface FlowErrorOptions {
  step?: string;
  meta?: Record<string, unknown>;
  category?: ErrorCategory;
}

/**
 * Registra la falla de un flujo (cobrar, enviar comanda, abrir caja…).
 * Un mismo error sólo se registra una vez aunque atraviese varias acciones.
 */
export function reportFlowError(flow: string, error: unknown, opts: FlowErrorOptions = {}) {
  try {
    if (error && typeof error === "object") {
      if (reported.has(error)) return;
      reported.add(error);
    }
    const message = textOf(error);
    const vista = currentView();
    const categoria = opts.category ?? classifyError(error);
    if (!once(fingerprint(`f:${flow}:${vista}`, message))) return;
    logEvent({
      kind: "error",
      action: `flujo:${flow}`,
      level: categoria === "sin_conexion" ? "warn" : "error",
      message,
      meta: {
        motor: "errores",
        origen: "flujo",
        flujo: flow,
        ...(opts.step ? { paso: opts.step } : {}),
        vista,
        categoria,
        ...(codeOf(error) ? { codigo: codeOf(error) } : {}),
        ...(error instanceof Error && error.stack ? { stack: error.stack.slice(0, 1500) } : {}),
        ...opts.meta,
      },
    });
  } catch {
    /* el motor nunca rompe una pantalla */
  }
}

/** Registra una pantalla que se cayó al dibujarse. */
export function reportViewError(view: string, error: unknown, componentStack?: string | null) {
  try {
    if (error && typeof error === "object") {
      if (reported.has(error)) return;
      reported.add(error);
    }
    const message = textOf(error);
    if (!once(fingerprint(`v:${view}`, message))) return;
    logEvent({
      kind: "error",
      action: `vista:${view}`,
      level: "error",
      message,
      meta: {
        motor: "errores",
        origen: "vista",
        vista: view,
        categoria: "pantalla",
        ...(error instanceof Error && error.stack ? { stack: error.stack.slice(0, 1500) } : {}),
        ...(componentStack ? { componentes: componentStack.slice(0, 1200) } : {}),
      },
    });
  } catch {
    /* noop */
  }
}

/** Registra un aviso de error que el usuario vio en pantalla. */
export function reportUserNotice(message: unknown) {
  try {
    const text = typeof message === "string" ? message : textOf(message);
    if (!text) return;
    const vista = currentView();
    if (!once(fingerprint(`a:${vista}`, text))) return;
    logEvent({
      kind: "error",
      action: `aviso:${vista}`,
      level: "warn",
      message: text,
      meta: {
        motor: "errores",
        origen: "aviso",
        vista,
        categoria: classifyError(text),
      },
    });
  } catch {
    /* noop */
  }
}

let toastTrapInstalled = false;

/** Engancha `toast.error` para que cada aviso de error quede registrado. */
export function installToastTrap() {
  if (toastTrapInstalled || typeof window === "undefined") return;
  toastTrapInstalled = true;
  try {
    const original = toast.error.bind(toast);
    const trapped: typeof toast.error = (message, data) => {
      if (typeof message === "string") reportUserNotice(message);
      return original(message, data);
    };
    (toast as { error: typeof toast.error }).error = trapped;
  } catch {
    /* sonner sin propiedades editables: seguimos sin la trampa */
  }
}

/**
 * Envuelve las acciones (funciones) de un store para registrar sus fallas
 * como flujos. El error se vuelve a lanzar: el comportamiento no cambia.
 */
export function wrapStoreActions<T extends object>(store: string, state: T): T {
  const out = { ...state } as Record<string, unknown>;
  for (const [key, value] of Object.entries(out)) {
    if (typeof value !== "function") continue;
    const fn = value as (...args: unknown[]) => unknown;
    const flow = `${store}.${key}`;
    out[key] = (...args: unknown[]) => {
      try {
        const result = fn(...args);
        if (result && typeof (result as Promise<unknown>).then === "function") {
          return (result as Promise<unknown>).catch((error: unknown) => {
            reportFlowError(flow, error);
            throw error;
          });
        }
        return result;
      } catch (error) {
        reportFlowError(flow, error);
        throw error;
      }
    };
  }
  return out as T;
}

/** Ejecuta un flujo suelto (fuera de un store) y registra si falla. */
export async function runFlow<R>(
  flow: string,
  fn: () => Promise<R> | R,
  opts: FlowErrorOptions = {},
): Promise<R> {
  try {
    return await fn();
  } catch (error) {
    reportFlowError(flow, error, opts);
    throw error;
  }
}

/** Sólo para pruebas: limpia el antirrebote. */
export function __resetErrorEngine() {
  seen.clear();
}
