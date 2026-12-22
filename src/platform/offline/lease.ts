import type { LeasePort } from "@/platform/ports";

/**
 * Lease de drenaje entre pestañas (Fase 3).
 *
 * Camino principal: Web Locks API (`navigator.locks`), que SÍ es atómica
 * entre pestañas del mismo origen. Se pide con `ifAvailable: true`: si otra
 * pestaña tiene el lock, `acquire()` resuelve `false` de inmediato y esta
 * pestaña no drena. El lock se mantiene hasta `release()` (o hasta que la
 * pestaña muere, caso en el que el navegador lo libera solo).
 *
 * Fallback explícito cuando Web Locks no existe (navegadores antiguos, SSR,
 * contextos sin DOM): lease en localStorage con TTL, documentado como NO
 * atómico. En ese camino dos pestañas pueden drenar en paralelo en el caso
 * borde; el efecto "una vez" NO depende del lease, sino de la idempotencia
 * transaccional del servidor (pos_checkout / pos_order_line_create).
 */

interface LockLike {
  request(
    name: string,
    options: { ifAvailable?: boolean },
    callback: (lock: unknown) => Promise<void> | void,
  ): Promise<unknown>;
}

function webLocks(): LockLike | null {
  if (typeof navigator === "undefined") return null;
  const locks = (navigator as Navigator & { locks?: LockLike }).locks;
  return locks && typeof locks.request === "function" ? locks : null;
}

const FALLBACK_KEY = "orderly-offline-lease";
const FALLBACK_TTL_MS = 15_000;

export function createWebLockLease(lockName = "orderly-offline-drain"): LeasePort {
  const locks = webLocks();

  if (locks) {
    let releaseFn: (() => void) | null = null;
    let held: Promise<unknown> | null = null;
    return {
      acquire() {
        if (held) return Promise.resolve(true);
        return new Promise<boolean>((resolve) => {
          let granted = false;
          held = locks.request(lockName, { ifAvailable: true }, async (lock) => {
            if (!lock) return;
            granted = true;
            await new Promise<void>((done) => {
              releaseFn = done;
            });
          });
          void held.then(
            () => {
              held = null;
              releaseFn = null;
              resolve(granted);
            },
            () => {
              held = null;
              releaseFn = null;
              resolve(granted);
            },
          );
        });
      },
      async release() {
        releaseFn?.();
      },
    };
  }

  // Fallback no atómico (sólo cuando no hay Web Locks). Ver comentario arriba.
  const owner =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `lease-${Date.now()}`;
  return {
    async acquire() {
      if (typeof window === "undefined") return true;
      try {
        const now = Date.now();
        const raw = window.localStorage.getItem(FALLBACK_KEY);
        const current = raw ? (JSON.parse(raw) as { owner?: string; until?: number }) : null;
        if (current?.owner === owner) {
          window.localStorage.setItem(
            FALLBACK_KEY,
            JSON.stringify({ owner, until: now + FALLBACK_TTL_MS }),
          );
          return true;
        }
        if (current && typeof current.until === "number" && current.until > now) return false;
        window.localStorage.setItem(
          FALLBACK_KEY,
          JSON.stringify({ owner, until: now + FALLBACK_TTL_MS }),
        );
        return true;
      } catch {
        return true; // Sin storage se drena igual: la idempotencia manda.
      }
    },
    async release() {
      if (typeof window === "undefined") return;
      try {
        const raw = window.localStorage.getItem(FALLBACK_KEY);
        const current = raw ? (JSON.parse(raw) as { owner?: string }) : null;
        if (current?.owner === owner) window.localStorage.removeItem(FALLBACK_KEY);
      } catch {
        /* nada que hacer */
      }
    },
  };
}
