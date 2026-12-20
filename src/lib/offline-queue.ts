/**
 * Cola offline del POS.
 *
 * Si se cae internet en pleno turno, el trabajo NO se pierde: mesas, comandas y
 * cobros se guardan en el navegador y se reenvían solos apenas vuelve la
 * conexión. Reglas de oro:
 *
 * - Persistente: vive en localStorage, así aguanta un refresco o un bloqueo de
 *   pantalla.
 * - En orden: se reenvía en el mismo orden en que se registró (FIFO).
 * - Sin cobros duplicados: cada cobro lleva su propia llave de idempotencia, de
 *   modo que si el servidor alcanzó a recibirlo, el reintento no cobra dos veces.
 * - Tolerante: un fallo de red se reintenta con espera creciente; un rechazo del
 *   servidor se marca para revisión humana (nunca se borra en silencio).
 * - Realista: no basta con lo que dice el navegador. Si una llamada falla por
 *   red, la app se considera "sin conexión" hasta que un latido responda.
 */

import { supabase } from "@/integrations/supabase/client";
import { dbErrorMessage } from "@/lib/db-errors";
import { kvGet, kvSet } from "@/lib/kv";
import { getPosToken } from "@/lib/pos-session";
import { createConnectionProbe } from "@/lib/connection-probe";

import { sucursalSlug } from "@/lib/sucursal";
import { tenantKey } from "@/lib/tenant-storage";

const QUEUE_KEY = () => tenantKey("orderly-offline-queue");
const QUEUE_VERSION = 3;

export interface KitchenOpPayload {
  /** Filas listas para insertar en kitchen_tickets. */
  rows: Record<string, unknown>[];
  /** Líneas del pedido que quedan marcadas como enviadas. */
  lineIds: string[];
  sentAt: string;
  tableCode: string;
}

export interface CheckoutOpPayload {
  tableId: string;
  tableCode: string;
  method: string;
  discount: number;
  tip: number;
  splits: number;
  charges: { method: string; amount: number }[];
  received: number | null;
  note: string | null;
  idempotencyKey: string;
  /** Total estimado en pantalla (sólo para mostrarlo mientras espera). */
  amount: number;
  /**
   * Datos congelados en el momento del cobro (cobro offline blindado).
   *
   * Sin ellos, al reenviarse el servidor recalculaba el consumo de la mesa,
   * usaba la caja que estuviera abierta en ese momento y el turno de quien
   * estuviera conectado: un cobro de anoche podía caer en la caja de hoy y por
   * un monto distinto al de la boleta que se le entregó al cliente.
   */
  /** Turno (token) de quien cobró, no el de quien esté conectado al reenviar. */
  token?: string | null;
  /** Caja abierta cuando se cobró. */
  cashSessionId?: string | null;
  /** Momento real del cobro. */
  chargedAt?: string;
  /** Total impreso en la boleta: es lo que el cliente pagó. */
  expectedTotal?: number;
}

/** Inserción diferida (mesas, pedidos, líneas). */
export interface InsertOpPayload {
  table: string;
  rows: Record<string, unknown>[];
  /** Columnas que quizá no existan aún en la base: se reintenta sin ellas. */
  optional?: string[];
  label: string;
  tableCode?: string | undefined;
}

/** Actualización diferida por id. */
export interface UpdateOpPayload {
  table: string;
  patch: Record<string, unknown>;
  ids: string[];
  optional?: string[];
  label: string;
  tableCode?: string | undefined;
}

/** Llamada a una función del servidor diferida. */
export interface RpcOpPayload {
  fn: string;
  args: Record<string, unknown>;
  /** true = la función necesita el token del turno vigente al reenviar. */
  withToken?: boolean;
  label: string;
  tableCode?: string | undefined;
}

export type OpBody =
  | { kind: "kitchen"; payload: KitchenOpPayload }
  | { kind: "checkout"; payload: CheckoutOpPayload }
  | { kind: "insert"; payload: InsertOpPayload }
  | { kind: "update"; payload: UpdateOpPayload }
  | { kind: "rpc"; payload: RpcOpPayload };

export type QueuedOp = {
  id: string;
  at: number;
  /** Contexto capturado al crear la operación; nunca se reenvía a otro local. */
  sucursalSlug: string | null;
  tries: number;
  lastError: string | null;
  /** Momento (epoch ms) desde el cual se puede reintentar. */
  nextTry: number;
  /** true = el servidor lo rechazó; necesita revisión humana. */
  blocked: boolean;
} & OpBody;

export interface OfflineQueueState {
  ops: QueuedOp[];
  /** Conexión real (navegador + último latido al servidor). */
  online: boolean;
  syncing: boolean;
  lastSyncAt: number | null;
}

let state: OfflineQueueState = {
  ops: [],
  online: true,
  syncing: false,
  lastSyncAt: null,
};

/** Última vez que el servidor respondió de verdad. */
let reachable = true;

const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function persist() {
  if (typeof window === "undefined") return;
  // IndexedDB: no bloquea el pintado y aguanta un corte largo con muchas
  // comandas y cobros en cola (localStorage se llenaba a los pocos MB).
  void kvSet(QUEUE_KEY(), { v: QUEUE_VERSION, ops: state.ops });
}

async function restore() {
  if (typeof window === "undefined") return;
  try {
    const parsed = await kvGet<{ v: number; ops: QueuedOp[] }>(QUEUE_KEY());
    if (!parsed || !Array.isArray(parsed.ops)) return;
    const actual = sucursalSlug();
    state = {
      ...state,
      ops: parsed.ops.map((o) => ({
        ...o,
        // Las colas v2 ya estaban aisladas por tenantKey; al migrarlas se fija
        // explícitamente ese mismo contexto para conservar operaciones válidas.
        sucursalSlug: o.sucursalSlug ?? actual,
        nextTry: o.nextTry ?? 0,
      })),
    };
    emit();
  } catch {
    /* cola ilegible: se ignora */
  }
}

function setState(patch: Partial<OfflineQueueState>) {
  state = { ...state, ...patch };
  emit();
}

export function getOfflineState(): OfflineQueueState {
  return state;
}

export function subscribeOfflineQueue(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** ¿El fallo es de red (sirve reintentar) o lo rechazó el servidor? */
export function isNetworkFailure(error: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error && "message" in error
        ? String((error as { message: unknown }).message)
        : String(error ?? "");
  return /failed to fetch|networkerror|load failed|fetch failed|network request failed|timeout|ecconn|err_internet|offline/i.test(
    message,
  );
}

/** El navegador dice que hay red. */
function browserOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine;
}

/**
 * Marca si el servidor está respondiendo. Cualquier parte de la app puede
 * avisar: así un wifi conectado pero sin salida se detecta igual.
 */
export function reportNetwork(ok: boolean) {
  if (reachable === ok) {
    if (state.online !== (ok && browserOnline())) setState({ online: ok && browserOnline() });
    return;
  }
  reachable = ok;
  setState({ online: ok && browserOnline() });
  if (ok) void flushQueue();
}

export function isOffline(): boolean {
  return !browserOnline() || !reachable;
}

/** Una operación sólo puede salir por el mismo contexto de sucursal donde nació. */
export function queueContextMatches(
  operationSucursalSlug: string | null | undefined,
  activeSucursalSlug: string | null | undefined,
): boolean {
  return (operationSucursalSlug ?? null) === (activeSucursalSlug ?? null);
}

/** Cuánto se espera al servidor antes de darlo por caído (ms). */
const PROBE_TIMEOUT_MS = 2500;

/**
 * Latido corto contra el servidor para confirmar si volvió la conexión.
 *
 * Con la señal cortada (wifi conectado pero sin salida) la petición se queda
 * colgada hasta el tiempo del sistema, y la caja seguía "esperando". Se corta
 * a los 2,5 s: pasado eso se asume sin conexión y se cobra offline al toque.
 */
async function checkConnection(): Promise<boolean> {
  if (!browserOnline()) return false;
  const ac = new AbortController();
  const corte = setTimeout(() => ac.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await supabase
      .from("restaurant_tables")
      .select("id")
      .limit(1)
      .abortSignal(ac.signal);
    const ok = !res.error || (!isNetworkFailure(res.error) && !ac.signal.aborted);
    reportNetwork(ok);
    return ok;
  } catch (e) {
    if (ac.signal.aborted) {
      reportNetwork(false);
      return false;
    }
    reportNetwork(!isNetworkFailure(e));
    return !isNetworkFailure(e);
  } finally {
    clearTimeout(corte);
  }
}

const recoveryProbe = createConnectionProbe({ check: checkConnection, healthy: Boolean });
const heartbeat = () => recoveryProbe.run();

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `op-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Identificador válido para insertar filas creadas sin internet. */
export function newLocalId(): string {
  return newId();
}

/** Encola una operación y devuelve su identificador local. */
export function enqueueOp(op: OpBody): string {
  const id = newId();
  setState({
    ops: [
      ...state.ops,
      {
        id,
        at: Date.now(),
        sucursalSlug: sucursalSlug(),
        tries: 0,
        lastError: null,
        nextTry: 0,
        blocked: false,
        ...op,
      },
    ],
  });
  persist();
  return id;
}

/** Descarta una operación bloqueada (la caja decidió resolverla a mano). */
export function discardOp(id: string) {
  setState({ ops: state.ops.filter((o) => o.id !== id) });
  persist();
}

/** Vuelve a habilitar el reintento de una operación bloqueada. */
export function retryOp(id: string) {
  setState({
    ops: state.ops.map((o) =>
      o.id === id ? { ...o, blocked: false, lastError: null, nextTry: 0 } : o,
    ),
  });
  persist();
  void flushQueue();
}

/** Inserta tolerando columnas que la base todavía no tenga. */
async function insertRows(table: string, rows: Record<string, unknown>[], optional: string[] = []) {
  const first = await supabase.from(table).insert(rows);
  if (!first.error) return;
  if (isNetworkFailure(first.error) || optional.length === 0) throw new Error(first.error.message);
  const clean = rows.map((r) => {
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) if (!optional.includes(k)) copy[k] = v;
    return copy;
  });
  const retry = await supabase.from(table).insert(clean);
  if (retry.error) throw new Error(retry.error.message);
}

/** Actualiza tolerando columnas que la base todavía no tenga. */
async function updateRows(
  table: string,
  patch: Record<string, unknown>,
  ids: string[],
  optional: string[] = [],
) {
  if (ids.length === 0) return;
  const first = await supabase.from(table).update(patch).in("id", ids);
  if (!first.error) return;
  if (isNetworkFailure(first.error) || optional.length === 0) throw new Error(first.error.message);
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) if (!optional.includes(k)) clean[k] = v;
  if (Object.keys(clean).length === 0) return;
  const retry = await supabase.from(table).update(clean).in("id", ids);
  if (retry.error) throw new Error(retry.error.message);
}

/**
 * Guarda la comanda sin riesgo de duplicarla en cocina.
 *
 * Cada envío lleva su propio `batch_id`. Si la red se corta justo entre el
 * insert y el marcado de líneas, el reintento vuelve a "insertar" la misma
 * comanda: el upsert por `batch_id` la reconoce y no sale dos veces.
 */
async function upsertKitchen(rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  if (rows.every((r) => r["batch_id"])) {
    const res = await supabase
      .from("kitchen_tickets")
      .upsert(rows, { onConflict: "batch_id", ignoreDuplicates: true });
    if (!res.error) return;
    if (isNetworkFailure(res.error)) throw new Error(dbErrorMessage(res.error));
    // Base sin la columna batch_id todavía (falta correr supabase/pos-offline.sql).
    const sinBatch = rows.map(({ batch_id: _b, ...rest }) => rest);
    await insertRows("kitchen_tickets", sinBatch, ["priority", "alert_note"]);
    return;
  }
  await insertRows("kitchen_tickets", rows, ["priority", "alert_note", "batch_id"]);
}

async function runOp(op: OpBody): Promise<void> {
  if (op.kind === "kitchen") {
    const { rows, lineIds, sentAt } = op.payload;
    await upsertKitchen(rows);
    if (lineIds.length > 0) {
      await updateRows("order_lines", { sent: true, sent_at: sentAt }, lineIds, ["sent_at"]);
    }
    return;
  }

  if (op.kind === "insert") {
    await insertRows(op.payload.table, op.payload.rows, op.payload.optional ?? []);
    return;
  }

  if (op.kind === "update") {
    await updateRows(op.payload.table, op.payload.patch, op.payload.ids, op.payload.optional ?? []);
    return;
  }

  if (op.kind === "rpc") {
    const args = op.payload.withToken
      ? { ...op.payload.args, p_token: getPosToken() }
      : op.payload.args;
    const res = await supabase.rpc(op.payload.fn, args);
    if (res.error) throw new Error(dbErrorMessage(res.error));
    return;
  }

  const p = op.payload;
  const token = p.token ?? getPosToken();
  // Cobro offline blindado: se reenvía con el monto de la boleta, la caja y el
  // momento del cobro congelados. Si el servidor todavía no tiene la función
  // blindada, se usa la de siempre para no dejar plata sin registrar.
  const blindado = await supabase.rpc("pos_checkout_offline", {
    p_token: token,
    p_table_id: p.tableId,
    p_method: p.method,
    p_discount: p.discount,
    p_tip: p.tip,
    p_splits: p.splits,
    p_charges: p.charges,
    p_received: p.received,
    p_note: p.note,
    p_idempotency_key: p.idempotencyKey,
    p_expected_total: Math.round(p.expectedTotal ?? p.amount),
    p_cash_session_id: p.cashSessionId ?? null,
    p_charged_at: p.chargedAt ?? new Date().toISOString(),
  });
  if (!blindado.error) return;
  if (isNetworkFailure(blindado.error)) throw new Error(dbErrorMessage(blindado.error));
  const falta = /PGRST202|could not find the function|does not exist/i.test(
    `${blindado.error.message} ${blindado.error.code ?? ""}`,
  );
  if (!falta) throw new Error(dbErrorMessage(blindado.error));

  const res = await supabase.rpc("pos_checkout", {
    p_token: token,
    p_table_id: p.tableId,
    p_method: p.method,
    p_discount: p.discount,
    p_tip: p.tip,
    p_splits: p.splits,
    p_charges: p.charges,
    p_received: p.received,
    p_note: p.note,
    p_idempotency_key: p.idempotencyKey,
  });
  if (res.error) throw new Error(dbErrorMessage(res.error));
}

/**
 * Ejecuta ahora si hay conexión; si no, deja la operación en la cola.
 * Devuelve "sent" cuando el servidor la recibió y "queued" cuando quedó
 * guardada en el equipo para reenviarse sola.
 *
 * Un rechazo del servidor (no de red) se propaga como error, igual que antes.
 */
export async function runOrQueue(op: OpBody): Promise<"sent" | "queued"> {
  if (isOffline()) {
    enqueueOp(op);
    return "queued";
  }
  try {
    await runOp(op);
    reportNetwork(true);
    return "sent";
  } catch (e) {
    if (!isNetworkFailure(e)) throw e;
    reportNetwork(false);
    enqueueOp(op);
    return "queued";
  }
}

let flushing = false;
/** Callback que el store del POS registra para recargar tras sincronizar. */
let onSynced: (() => void) | null = null;

export function setOfflineSyncHandler(fn: (() => void) | null) {
  onSynced = fn;
}

/** Espera creciente entre reintentos: 5 s, 10 s, 20 s… hasta 2 minutos. */
function backoff(tries: number): number {
  return Math.min(120000, 5000 * 2 ** Math.max(0, tries - 1));
}

/**
 * Intenta enviar todo lo pendiente. Se detiene ante cualquier fallo para no
 * saltarse una operación de la que dependan las siguientes (por ejemplo, una
 * línea de pedido rechazada antes de su comanda de cocina).
 */
export async function flushQueue(): Promise<void> {
  if (flushing) return;
  if (typeof window === "undefined") return;
  const now = Date.now();
  const pending = state.ops.filter((o) => !o.blocked && o.nextTry <= now);
  if (pending.length === 0) return;
  if (!browserOnline()) return;

  flushing = true;
  setState({ syncing: true });
  let sent = 0;
  try {
    for (const op of pending) {
      const actual = sucursalSlug();
      if (!queueContextMatches(op.sucursalSlug, actual)) {
        setState({
          ops: state.ops.map((o) =>
            o.id === op.id
              ? {
                  ...o,
                  blocked: true,
                  lastError:
                    "La sucursal activa cambió; revisar esta operación en el local original",
                }
              : o,
          ),
        });
        persist();
        continue;
      }
      try {
        await runOp(op);
        setState({ ops: state.ops.filter((o) => o.id !== op.id) });
        persist();
        sent += 1;
        reportNetwork(true);
      } catch (e) {
        const message = e instanceof Error ? e.message : "Error desconocido";
        const network = isNetworkFailure(e);
        setState({
          ops: state.ops.map((o) =>
            o.id === op.id
              ? {
                  ...o,
                  tries: o.tries + 1,
                  lastError: message,
                  blocked: !network,
                  nextTry: network ? Date.now() + backoff(o.tries + 1) : 0,
                }
              : o,
          ),
        });
        persist();
        // No se adelantan operaciones dependientes tras ningún error. Los
        // rechazos quedan bloqueados para revisión humana y no habilitan una
        // comanda o un cobro posterior que dependa de ellos.
        if (network) {
          reportNetwork(false);
        }
        break;
      }
    }
  } finally {
    flushing = false;
    setState({ syncing: false, lastSyncAt: sent > 0 ? Date.now() : state.lastSyncAt });
    if (sent > 0) onSynced?.();
  }
}

let queueUsers = 0;
let stopQueue: (() => void) | null = null;
/** Arranca la cola: restaura lo pendiente y vigila la conexión. */
export function startOfflineQueue(): () => void {
  if (typeof window === "undefined") return () => {};
  queueUsers += 1;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    queueUsers -= 1;
    if (queueUsers === 0) {
      stopQueue?.();
      stopQueue = null;
    }
  };
  if (queueUsers > 1) return release;
  let stopped = false;
  let ticking: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  void restore().then(() => flushQueue());
  setState({ online: browserOnline() && reachable });

  const goOnline = () => {
    setState({ online: browserOnline() && reachable });
    void tick();
  };
  const goOffline = () => {
    reachable = false;
    setState({ online: false });
  };

  window.addEventListener("online", goOnline);
  window.addEventListener("offline", goOffline);
  const schedule = () => {
    if (stopped || document.hidden) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(
      () => void tick(),
      isOffline() ? Math.max(5000, recoveryProbe.delay()) : 15000,
    );
  };
  const tick = (): Promise<void> => {
    if (stopped || document.hidden) return Promise.resolve();
    if (ticking) return ticking;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    ticking = (async () => {
      if (isOffline() && !(await heartbeat())) return;
      if (!stopped) await flushQueue();
    })().finally(() => {
      ticking = null;
      schedule();
    });
    return ticking;
  };
  schedule();
  const alVolver = () => {
    if (document.hidden) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      return;
    }
    void tick();
  };
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", alVolver);
  }

  void heartbeat().then(async (ok) => {
    if (ok && !stopped) await flushQueue();
  });

  stopQueue = () => {
    stopped = true;
    window.removeEventListener("online", goOnline);
    window.removeEventListener("offline", goOffline);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", alVolver);
    }
    if (timer) clearTimeout(timer);
  };
  return release;
}
