import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  CheckCircle2,
  ChevronDown,
  CloudOff,
  RefreshCw,
  Satellite,
  Snail,
  Trash2,
  WifiOff,
} from "lucide-react";
import { connectionMessage } from "@/lib/connection-mood";
import { getSignalQuality, subscribeSignalQuality, type SignalQuality } from "@/lib/signal-quality";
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
const GOOD_SIGNAL: SignalQuality = { slow: false, medianMs: null };

/** Señal percibida (lenta o normal) según tiempos reales de respuesta. */
export function useSignalQuality(): SignalQuality {
  return useSyncExternalStore(subscribeSignalQuality, getSignalQuality, () => GOOD_SIGNAL);
}

function useBrowserOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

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
 * Aviso discreto y con buen ánimo de la conexión del POS.
 *
 * Una pastilla pequeña en la esquina con un titular amable ("buscando el
 * satélite más cercano", "la antena está dando un internet lento") para que
 * el personal sienta que la app sigue en pie y sólo falta señal. Al tocarla
 * se abre la explicación honesta (qué pasa, qué queda guardado) y el detalle
 * para reintentar o descartar rechazos del servidor. Al perder la señal la
 * explicación se abre sola unos segundos. Cuando todo se sube, celebra y
 * desaparece.
 */
export function OfflineBar() {
  const { ops, online, syncing } = useOfflineQueue();
  const { slow } = useSignalQuality();
  const browserOnline = useBrowserOnline();
  const [open, setOpen] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => startOfflineQueue(), []);

  const pending = ops.length;
  const comandas = ops.filter((o) => o.kind === "kitchen").length;
  const cobros = ops.filter((o) => o.kind === "checkout").length;
  const cambios = pending - comandas - cobros;
  const blocked = ops.filter((o) => o.blocked);

  const msg = connectionMessage(
    { browserOnline, online, pending, syncing, blocked: blocked.length, slow, justSynced },
    now,
  );
  const visible = msg.mood !== "ok";

  // Rota el titular mientras el aviso está visible (sin re-renders si no).
  useEffect(() => {
    if (!visible) return;
    const t = window.setInterval(() => setNow(Date.now()), 12_000);
    return () => window.clearInterval(t);
  }, [visible]);

  // Al quedar la cola vacía con internet, se confirma brevemente y se cierra.
  const wasTrouble = useRef(false);
  useEffect(() => {
    if (!online || pending > 0) {
      wasTrouble.current = true;
      return;
    }
    if (!wasTrouble.current) return;
    wasTrouble.current = false;
    setOpen(false);
    setJustSynced(true);
    const t = window.setTimeout(() => setJustSynced(false), 4000);
    return () => window.clearTimeout(t);
  }, [online, pending]);

  // Al cortarse la señal, la explicación se abre sola unos segundos.
  useEffect(() => {
    if (online) return;
    setOpen(true);
    const t = window.setTimeout(() => setOpen(false), 7000);
    return () => window.clearTimeout(t);
  }, [online]);

  // Los rechazos del servidor sí piden atención: se abre el detalle.
  useEffect(() => {
    if (blocked.length > 0) setOpen(true);
  }, [blocked.length]);

  if (!visible) return null;

  const tone =
    msg.mood === "blocked"
      ? "bg-coral text-coral-foreground"
      : msg.mood === "back"
        ? "bg-lime text-lime-foreground"
        : msg.mood === "syncing" || msg.mood === "slow"
          ? "bg-butter"
          : "bg-card";

  const Icon =
    msg.mood === "blocked"
      ? CloudOff
      : msg.mood === "back"
        ? CheckCircle2
        : msg.mood === "slow"
          ? Snail
          : msg.mood === "offline"
            ? WifiOff
            : msg.mood === "syncing"
              ? RefreshCw
              : Satellite;

  return (
    <div className="pointer-events-none fixed bottom-3 left-3 z-40 flex max-w-[min(22rem,calc(100vw-1.5rem))] flex-col items-start gap-1.5">
      {open && (
        <div className="pointer-events-auto pop w-full rounded-2xl border-2 border-ink bg-card p-3 text-xs">
          <p className="font-semibold">{msg.headline}</p>
          <p className="mt-1 text-ink/75">{msg.detail}</p>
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
        aria-live="polite"
        title={msg.detail}
        className={`pointer-events-auto inline-flex max-w-full items-center gap-1.5 rounded-full border-2 border-ink px-2.5 py-1 text-[11px] font-semibold shadow-sm ${tone}`}
      >
        <Icon
          className={`size-3.5 shrink-0 ${msg.mood === "syncing" && syncing ? "animate-spin" : ""} ${msg.mood === "unreachable" || msg.mood === "offline" ? "animate-pulse" : ""}`}
          aria-hidden
        />
        <span className="min-w-0 truncate">{msg.headline}</span>
        {pending > 0 && msg.mood !== "blocked" && (
          <span className="shrink-0 rounded-full border border-ink/40 px-1.5 text-[10px]">
            {pending}
          </span>
        )}
        <ChevronDown
          className={`size-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
    </div>
  );
}
