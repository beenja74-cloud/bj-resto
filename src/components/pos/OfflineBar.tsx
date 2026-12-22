import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckCircle2, ChevronDown, CloudOff, RefreshCw, Trash2, WifiOff } from "lucide-react";
import {
  discardOp,
  flushQueue,
  getOfflineState,
  retryOp,
  startOfflineQueue,
  subscribeOfflineQueue,
  type OfflineQueueState,
  type QueuedOp,
} from "@/lib/offline-queue";

const EMPTY: OfflineQueueState = { ops: [], online: true, syncing: false, lastSyncAt: null };

/** Estado vivo de la cola offline (comandas y cobros por enviar). */
export function useOfflineQueue(): OfflineQueueState {
  return useSyncExternalStore(subscribeOfflineQueue, getOfflineState, () => EMPTY);
}

/** Texto corto y claro de una operación pendiente. */
function opLabel(op: QueuedOp): string {
  const mesa =
    "tableCode" in op.payload && op.payload.tableCode ? ` mesa ${op.payload.tableCode}` : "";
  if (op.kind === "kitchen") return `Comanda${mesa || ` mesa ${op.payload.tableCode}`}`;
  if (op.kind === "checkout") return `Cobro mesa ${op.payload.tableCode}`;
  return `${op.payload.label}${mesa}`;
}

/**
 * Aviso discreto de conexión del POS.
 *
 * En vez de una barra que tapa la pantalla, se muestra una pastilla pequeña
 * en la esquina: color y número indican si falta subir algo. Al tocarla se
 * abre el detalle (reintentar, descartar, ver rechazos del servidor). Cuando
 * todo se sube, avisa "todo al día" unos segundos y desaparece sola.
 */
export function OfflineBar() {
  const { ops, online, syncing } = useOfflineQueue();
  const [open, setOpen] = useState(false);
  const [justSynced, setJustSynced] = useState(false);

  useEffect(() => startOfflineQueue(), []);

  const pending = ops.length;
  const comandas = ops.filter((o) => o.kind === "kitchen").length;
  const cobros = ops.filter((o) => o.kind === "checkout").length;
  const cambios = pending - comandas - cobros;
  const blocked = ops.filter((o) => o.blocked);

  // Al quedar la cola vacía con internet, se confirma brevemente y se cierra.
  useEffect(() => {
    if (!online || pending > 0) return;
    setOpen(false);
    setJustSynced(true);
    const t = window.setTimeout(() => setJustSynced(false), 4000);
    return () => window.clearTimeout(t);
  }, [online, pending]);

  // Los rechazos del servidor sí piden atención: se abre el detalle.
  useEffect(() => {
    if (blocked.length > 0) setOpen(true);
  }, [blocked.length]);

  if (online && pending === 0 && !justSynced) return null;

  const tone = blocked.length
    ? "bg-coral text-coral-foreground"
    : online
      ? pending > 0
        ? "bg-butter"
        : "bg-lime text-lime-foreground"
      : "bg-card";

  const chipText =
    blocked.length > 0
      ? `${blocked.length} rechazado${blocked.length === 1 ? "" : "s"}`
      : online
        ? pending > 0
          ? syncing
            ? `Subiendo ${pending}`
            : `${pending} por subir`
          : "Todo al día"
        : pending > 0
          ? `Sin internet · ${pending}`
          : "Sin internet";

  return (
    <div className="pointer-events-none fixed bottom-3 left-3 z-40 flex max-w-[min(22rem,calc(100vw-1.5rem))] flex-col items-start gap-1.5">
      {open && (
        <div className="pointer-events-auto pop w-full rounded-2xl border-2 border-ink bg-card p-3 text-xs">
          <p className="font-semibold">
            {online
              ? "Hay trabajo guardado en este equipo por subir."
              : "Sin internet: sigue tomando comandas y cobrando. Todo queda guardado y se envía solo al volver la conexión."}
          </p>
          {pending > 0 && (
            <p className="mt-1 text-ink/65">
              {[
                comandas > 0 ? `${comandas} comanda${comandas === 1 ? "" : "s"}` : "",
                cobros > 0 ? `${cobros} cobro${cobros === 1 ? "" : "s"}` : "",
                cambios > 0 ? `${cambios} cambio${cambios === 1 ? "" : "s"} de sala` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
              {" por enviar"}
            </p>
          )}
          {pending > 0 && online && (
            <button
              type="button"
              onClick={() => void flushQueue()}
              className="mt-2 inline-flex items-center gap-1 rounded-lg border-2 border-ink bg-canvas px-2 py-1 font-semibold"
            >
              <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} aria-hidden />
              Reintentar ahora
            </button>
          )}

          {blocked.length > 0 && (
            <div className="mt-2 space-y-1 rounded-xl border-2 border-ink bg-coral/25 p-2 text-[11px]">
              {blocked.map((op) => (
                <div key={op.id} className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold">{opLabel(op)} · el servidor lo rechazó</span>
                  <span className="min-w-0 truncate text-ink/70">{op.lastError}</span>
                  <button
                    type="button"
                    onClick={() => void retryOp(op.id)}
                    className="rounded-lg border-2 border-ink bg-card px-2 py-0.5 font-semibold"
                  >
                    Reintentar
                  </button>
                  <button
                    type="button"
                    onClick={() => void discardOp(op.id)}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-ink bg-card px-2 py-0.5 font-semibold"
                  >
                    <Trash2 className="size-3" aria-hidden />
                    Descartar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-2.5 py-1 text-[11px] font-semibold shadow-sm ${tone}`}
      >
        {blocked.length > 0 || (online && pending > 0) ? (
          <CloudOff className="size-3.5 shrink-0" aria-hidden />
        ) : online ? (
          <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
        ) : (
          <WifiOff className="size-3.5 shrink-0" aria-hidden />
        )}
        {chipText}
        <ChevronDown
          className={`size-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
    </div>
  );
}
