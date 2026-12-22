/**
 * Puertos de plataforma (Fase 1): reloj, IDs, logging, storage y lease.
 *
 * Los motores dependen de estas interfaces, no de implementaciones concretas
 * (Date.now, crypto, localStorage, Supabase). La infraestructura inyecta los
 * adaptadores reales; los tests inyectan dobles deterministas. Ningún puerto
 * concede autorización: scope/rol se validan siempre en servidor.
 */

export interface ClockPort {
  now(): number;
}

export interface IdPort {
  /** UUID estable para comandos offline e idempotencia de transporte. */
  newCommandId(): string;
  /** UUID para entidades creadas localmente (mismo contrato que newLocalId). */
  newLocalId(): string;
}

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LoggerPort {
  log(level: LogLevel, message: string, meta?: Record<string, unknown>): void;
}

export interface KeyValueStoragePort {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/**
 * Lease exclusivo de drenaje entre pestañas. `acquire` resuelve `true` sólo
 * si esta pestaña obtuvo el lock; `release` lo libera. Implementación real:
 * Web Locks API (`src/platform/offline/lease.ts`) con fallback explícito.
 */
export interface LeasePort {
  acquire(): Promise<boolean>;
  release(): Promise<void>;
}

/** Adaptadores por defecto seguros para SSR/tests (sin navegador). */
export const systemClock: ClockPort = { now: () => Date.now() };

export const cryptoIdPort: IdPort = {
  newCommandId() {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
    return `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  },
  newLocalId() {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    const c = typeof crypto !== "undefined" ? (crypto as Crypto) : undefined;
    if (c && "getRandomValues" in c) {
      c.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  },
};

export const consoleLogger: LoggerPort = {
  log(level, message, meta) {
    const line = `[${level}] ${message}`;
    if (level === "error") console.error(line, meta ?? "");
    else if (level === "warn") console.warn(line, meta ?? "");
    else console.log(line, meta ?? "");
  },
};

/** Lease sin exclusión: sólo para SSR/tests donde no hay pestañas que coordinar. */
export const noopLease: LeasePort = {
  async acquire() {
    return true;
  },
  async release() {},
};
