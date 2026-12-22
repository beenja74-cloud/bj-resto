import { create } from "zustand";
import { usePos } from "@/store/pos-store";
import type { PosState } from "@/store/pos/types";

/**
 * Motor cocina (Fase 2 — estado de UI por motor/scope).
 *
 * Superficie mínima del KDS sobre el slice `kitchen` + estado de carga común:
 * los consumidores nuevos deben usar `useCocina` con selector por campo en
 * vez de `usePos()` completo. Al cambiar de tenant/sucursal, `usePos` se
 * vacía (`bjresto:tenant-change` en pos-store) y este hook deja de resolver
 * datos del scope anterior. Sin reglas duplicadas: el slice sigue siendo la
 * única implementación mientras dura la migración.
 */
export type CocinaState = Pick<
  PosState,
  | "tickets"
  | "loaded"
  | "loading"
  | "error"
  | "tenantScope"
  | "setTicketStatus"
  | "setTicketLineDelivered"
  | "setTicketPriority"
  | "load"
  | "subscribeLive"
>;

/** Selector tipado: úsalo con un campo concreto para evitar re-renders. */
export function cocinaSelector<T>(select: (s: CocinaState) => T) {
  return select;
}

export function useCocina(): CocinaState;
export function useCocina<T>(selector: (s: CocinaState) => T): T;
export function useCocina<T>(selector?: (s: CocinaState) => T): unknown {
  const select: (s: PosState) => unknown = selector
    ? (s) => selector(s as unknown as CocinaState)
    : (s) => s;
  return usePos(select);
}

/** Fábrica por scope para tests (tenantId+sucursalId+actorId ya validados). */
export function createCocinaStore(initial: Partial<CocinaState> = {}) {
  const empty: CocinaState = {
    tickets: [],
    loaded: false,
    loading: false,
    error: null,
    tenantScope: "",
    setTicketStatus: async () => {},
    setTicketLineDelivered: async () => {},
    setTicketPriority: async () => {},
    load: async () => {},
    subscribeLive: () => () => {},
    ...initial,
  };
  return create<CocinaState>()(() => empty);
}

export type CocinaStore = ReturnType<typeof createCocinaStore>;
