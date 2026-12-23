/**
 * Calidad de señal percibida por el equipo.
 *
 * Mide cuánto tardan las peticiones reales al servidor (las mismas que usa el
 * POS, sin peticiones extra) y, cuando el navegador lo informa, el tipo de
 * red. Sirve sólo para avisar con tiempo "la señal viene lenta"; nunca decide
 * si algo se guarda u offline: eso sigue siendo trabajo de la cola offline.
 */

export interface SignalQuality {
  /** true = las últimas respuestas vienen lentas o la red es 2G. */
  slow: boolean;
  /** Mediana reciente en ms (null sin muestras). */
  medianMs: number | null;
}

/** Sobre esta mediana (ms) se considera señal lenta. */
export const SLOW_MEDIAN_MS = 3500;
/** Muestras recientes a considerar. */
const WINDOW = 6;
/** Mínimo de muestras para opinar. */
const MIN_SAMPLES = 3;
/** Una muestra vieja ya no describe la señal actual (ms). */
const MAX_AGE_MS = 90_000;

type Sample = { at: number; ms: number };

let samples: Sample[] = [];
let current: SignalQuality = { slow: false, medianMs: null };
const listeners = new Set<() => void>();

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

interface NetworkInformationLike {
  effectiveType?: string;
  rtt?: number;
  saveData?: boolean;
}

function browserSaysSlow(): boolean {
  if (typeof navigator === "undefined") return false;
  const c = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  if (!c) return false;
  if (c.effectiveType === "slow-2g" || c.effectiveType === "2g") return true;
  return typeof c.rtt === "number" && c.rtt >= 1500;
}

/** Calcula la calidad desde muestras (puro, para pruebas). */
export function computeSignal(list: Sample[], now: number, slowNetwork = false): SignalQuality {
  const fresh = list.filter((s) => now - s.at <= MAX_AGE_MS).slice(-WINDOW);
  const medianMs = fresh.length ? Math.round(median(fresh.map((s) => s.ms))) : null;
  const slowByTime = fresh.length >= MIN_SAMPLES && (medianMs ?? 0) >= SLOW_MEDIAN_MS;
  return { slow: slowByTime || slowNetwork, medianMs };
}

function refresh(now = Date.now()) {
  samples = samples.filter((s) => now - s.at <= MAX_AGE_MS).slice(-WINDOW);
  const next = computeSignal(samples, now, browserSaysSlow());
  if (next.slow !== current.slow || next.medianMs !== current.medianMs) {
    current = next;
    listeners.forEach((l) => l());
  }
}

/** Registra cuánto tardó una petición que sí respondió. */
export function recordResponseTime(ms: number, now = Date.now()) {
  if (!Number.isFinite(ms) || ms < 0) return;
  samples.push({ at: now, ms });
  refresh(now);
}

export function getSignalQuality(): SignalQuality {
  return current;
}

export function subscribeSignalQuality(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Envuelve un fetch para medir su tiempo de respuesta sin cambiarlo. */
export function timedFetch(base: typeof fetch): typeof fetch {
  return async (input, init) => {
    const started = typeof performance !== "undefined" ? performance.now() : Date.now();
    const res = await base(input, init);
    try {
      const ended = typeof performance !== "undefined" ? performance.now() : Date.now();
      recordResponseTime(ended - started);
    } catch {
      /* medir nunca rompe la petición */
    }
    return res;
  };
}

export function __resetSignalQuality() {
  samples = [];
  current = { slow: false, medianMs: null };
}
