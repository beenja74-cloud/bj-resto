import { create } from "zustand";
import { usePos } from "@/store/pos-store";
import type { PosState } from "@/store/pos/types";

/**
 * Motor piloto: garzonaje / salón (Fase 4).
 *
 * Store pequeño y ligado al scope validado: lee/escribe el slice `tables`
 * del store POS como adaptador temporal, pero expone sólo la superficie del
 * salón. Al cambiar de tenant/sucursal se limpia igual que `usePos`
 * (listener `bjresto:tenant-change` en pos-store) y este hook deja de
 * resolver datos del scope anterior porque el slice ya fue vaciado.
 *
 * Los componentes nuevos deben consumir `useGarzonaje` (o los selectores
 * por campo) en vez de `usePos()` completo: menos re-renders, frontera
 * explícita y migración vertical sin tocar reglas de servidor.
 */
export type GarzonajeState = Pick<
  PosState,
  | "sections"
  | "tables"
  | "loaded"
  | "loading"
  | "tenantScope"
  | "createSection"
  | "createSectionWithTables"
  | "setGuests"
  | "deleteSection"
  | "createTable"
  | "updateTable"
  | "deleteTable"
  | "openTable"
  | "markToPay"
  | "freeTable"
  | "assignTable"
  | "autoBalance"
  | "load"
>;

/** Selector tipado: úsalo con un campo concreto para evitar re-renders. */
export function garzonajeSelector<T>(select: (s: GarzonajeState) => T) {
  return select;
}

/**
 * Lee el estado del salón desde el store POS (adaptador temporal de la Fase 4).
 * Import dinámico diferido en el tipo: el store real se registra en pos-store
 * para no crear ciclo de imports (pos-store -> slices -> offline-queue).
 */
export function useGarzonaje(): GarzonajeState;
export function useGarzonaje<T>(selector: (s: GarzonajeState) => T): T;
export function useGarzonaje<T>(selector?: (s: GarzonajeState) => T): unknown {
  // Selector real de Zustand: el componente sólo se re-renderiza cuando
  // cambia el valor seleccionado, nunca por todo el store POS. Sin selector
  // se devuelve el slice completo (compatibilidad con consumidores actuales).
  // Una sola llamada incondicional (reglas de hooks): el selector elegido
  // se pasa al propio store, así Zustand compara sólo ese valor. Sin
  // selector se usa identidad y se devuelve el estado completo del POS
  // tipado como slice de garzonaje (los campos extra se ignoran al usarlo).
  const select: (s: PosState) => unknown = selector
    ? (s) => selector(s as unknown as GarzonajeState)
    : (s) => s;
  return usePos(select);
}

/** Fábrica para tests y para stores por scope (tenantId+sucursalId+actorId). */
export function createGarzonajeStore(initial: Partial<GarzonajeState> = {}) {
  const empty: GarzonajeState = {
    sections: [],
    tables: [],
    loaded: false,
    loading: false,
    tenantScope: "",
    createSection: async () => {},
    createSectionWithTables: async () => {},
    setGuests: async () => {},
    deleteSection: async () => {},
    createTable: async () => {},
    updateTable: async () => {},
    deleteTable: async () => {},
    openTable: async () => {},
    markToPay: async () => {},
    freeTable: async () => {},
    assignTable: async () => {},
    autoBalance: async () => 0,
    load: async () => {},
    ...initial,
  };
  return create<GarzonajeState>()(() => empty);
}

export type GarzonajeStore = ReturnType<typeof createGarzonajeStore>;
