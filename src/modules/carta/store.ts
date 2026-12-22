import { create } from "zustand";
import { usePos } from "@/store/pos-store";
import type { PosState } from "@/store/pos/types";

/**
 * Motor carta (Fase 2 — estado de UI por motor/scope).
 *
 * Superficie mínima de categorías/productos sobre el slice `menu` + estado
 * de carga común. Los consumidores nuevos deben usar `useCarta` con selector
 * por campo en vez de `usePos()` completo. Al cambiar de tenant/sucursal,
 * `usePos` se vacía y este hook deja de resolver datos del scope anterior.
 * Sin reglas duplicadas: el slice sigue siendo la única implementación.
 */
export type CartaState = Pick<
  PosState,
  | "categories"
  | "menu"
  | "loaded"
  | "loading"
  | "tenantScope"
  | "createCategory"
  | "deleteCategory"
  | "createMenuItem"
  | "updateMenuItem"
  | "deleteMenuItem"
  | "toggleAvailability"
  | "updateMenuPrice"
  | "load"
>;

/** Selector tipado: úsalo con un campo concreto para evitar re-renders. */
export function cartaSelector<T>(select: (s: CartaState) => T) {
  return select;
}

export function useCarta(): CartaState;
export function useCarta<T>(selector: (s: CartaState) => T): T;
export function useCarta<T>(selector?: (s: CartaState) => T): unknown {
  const select: (s: PosState) => unknown = selector
    ? (s) => selector(s as unknown as CartaState)
    : (s) => s;
  return usePos(select);
}

/** Fábrica por scope para tests (tenantId+sucursalId+actorId ya validados). */
export function createCartaStore(initial: Partial<CartaState> = {}) {
  const empty: CartaState = {
    categories: [],
    menu: [],
    loaded: false,
    loading: false,
    tenantScope: "",
    createCategory: async () => {},
    deleteCategory: async () => {},
    createMenuItem: async () => {},
    updateMenuItem: async () => {},
    deleteMenuItem: async () => {},
    toggleAvailability: async () => {},
    updateMenuPrice: async () => {},
    load: async () => {},
    ...initial,
  };
  return create<CartaState>()(() => empty);
}

export type CartaStore = ReturnType<typeof createCartaStore>;
