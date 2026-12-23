import { create } from "zustand";
import { usePos } from "@/store/pos-store";
import type { PosState } from "@/store/pos/types";

/**
 * Motor administración de restaurante (Fase 6 — primera fachada de UI).
 *
 * Superficie mínima sobre el estado de equipo del POS: personal de la
 * sucursal (`staff`), actor activo del dispositivo (`actor`/`setActor`) y
 * avisos operativos (`operationalNotices`). Los consumidores de turnos,
 * propinas, caja y garzón leen el equipo desde aquí en vez de `usePos()`.
 *
 * Sin reglas duplicadas: el slice sigue siendo la única implementación. El
 * actor es contexto de UI para atribuir acciones; nunca concede permisos
 * (los resuelven RLS/RPC con la sesión del servidor). Al cambiar de
 * tenant/sucursal `usePos` se vacía y este hook deja de resolver datos del
 * scope anterior.
 */
export type AdministracionState = Pick<
  PosState,
  | "staff"
  | "actor"
  | "setActor"
  | "operationalNotices"
  | "loaded"
  | "loading"
  | "tenantScope"
  | "load"
>;

/** Selector tipado: úsalo con un campo concreto para evitar re-renders. */
export function administracionSelector<T>(select: (s: AdministracionState) => T) {
  return select;
}

export function useAdministracion(): AdministracionState;
export function useAdministracion<T>(selector: (s: AdministracionState) => T): T;
export function useAdministracion<T>(selector?: (s: AdministracionState) => T): unknown {
  const select: (s: PosState) => unknown = selector
    ? (s) => selector(s as unknown as AdministracionState)
    : (s) => s;
  return usePos(select);
}

/** Fábrica por scope para tests (tenantId+sucursalId+actorId ya validados). */
export function createAdministracionStore(initial: Partial<AdministracionState> = {}) {
  const empty: AdministracionState = {
    staff: [],
    actor: null,
    setActor: () => {},
    operationalNotices: [],
    loaded: false,
    loading: false,
    tenantScope: "",
    load: async () => {},
    ...initial,
  };
  return create<AdministracionState>()(() => empty);
}

export type AdministracionStore = ReturnType<typeof createAdministracionStore>;
