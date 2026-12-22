import { create } from "zustand";
import { usePos } from "@/store/pos-store";
import type { PosState } from "@/store/pos/types";

/**
 * Motor caja/pagos (Fase 2 — estado de UI por motor/scope, dinero protegido).
 *
 * Superficie mínima sobre el slice `payments` + lecturas de apoyo ya
 * validadas (mesas/pedido abierto/staff). Este hook NO cambia ninguna regla
 * de dinero: `pay`/`voidPayment` siguen siendo los del slice, que delegan el
 * monto real al servidor (`pos_checkout` recalcula desde order_lines),
 * generan la llave idempotente por cobro, congelan turno/caja/momento/total
 * en el cobro offline y exigen motivo para anular. El `amount` que recibe
 * `pay` es sólo preview de pantalla; jamás se presenta como total cobrado.
 *
 * Al cambiar de tenant/sucursal, `usePos` se vacía y este hook deja de
 * resolver datos del scope anterior. Sin reglas duplicadas.
 */
export type CajaState = Pick<
  PosState,
  | "payments"
  | "history"
  | "historyLoading"
  | "staffStats"
  | "staffStatsLoading"
  | "pay"
  | "voidPayment"
  | "loadHistory"
  | "loadStaffStats"
  | "tables"
  | "orders"
  | "staff"
  | "loaded"
  | "loading"
  | "tenantScope"
>;

/** Selector tipado: úsalo con un campo concreto para evitar re-renders. */
export function cajaSelector<T>(select: (s: CajaState) => T) {
  return select;
}

export function useCaja(): CajaState;
export function useCaja<T>(selector: (s: CajaState) => T): T;
export function useCaja<T>(selector?: (s: CajaState) => T): unknown {
  const select: (s: PosState) => unknown = selector
    ? (s) => selector(s as unknown as CajaState)
    : (s) => s;
  return usePos(select);
}

/** Fábrica por scope para tests (tenantId+sucursalId+actorId ya validados). */
export function createCajaStore(initial: Partial<CajaState> = {}) {
  const empty: CajaState = {
    payments: [],
    history: [],
    historyLoading: false,
    staffStats: null,
    staffStatsLoading: false,
    pay: async () => null,
    voidPayment: async () => {},
    loadHistory: async () => {},
    loadStaffStats: async () => {},
    tables: [],
    orders: [],
    staff: [],
    loaded: false,
    loading: false,
    tenantScope: "",
    ...initial,
  };
  return create<CajaState>()(() => empty);
}

export type CajaStore = ReturnType<typeof createCajaStore>;
