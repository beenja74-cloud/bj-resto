import { create } from "zustand";
import { usePos } from "@/store/pos-store";
import type { PosState } from "@/store/pos/types";

/**
 * Motor pedidos (Fase 2/5 — estado de UI por motor/scope, dinero protegido).
 *
 * Superficie mínima sobre el slice `orders` (líneas del pedido) más el envío
 * a cocina y lecturas de apoyo (personal, carga). Este hook NO cambia ninguna
 * regla de dinero ni de líneas: `addLine`/`changeQty`/`removeLine`/
 * `updateLine`/`setLinePriority` siguen siendo los del slice, que crean la
 * línea con el mismo UUID que guarda la base (`pos_order_line_create`),
 * exigen motivo para anular y encolan offline detrás del alta. Los totales
 * se siguen calculando desde `order.lines` (`lineTotal`/`orderTotal`) y el
 * monto real lo recalcula el servidor al cobrar.
 *
 * Al cambiar de tenant/sucursal, `usePos` se vacía y este hook deja de
 * resolver datos del scope anterior. Sin reglas duplicadas.
 */
export type PedidosState = Pick<
  PosState,
  | "orders"
  | "addLine"
  | "updateNote"
  | "changeQty"
  | "removeLine"
  | "updateLine"
  | "setLinePriority"
  | "sendToKitchen"
  | "staff"
  | "loaded"
  | "loading"
  | "error"
  | "tenantScope"
>;

/** Selector tipado: úsalo con un campo concreto para evitar re-renders. */
export function pedidosSelector<T>(select: (s: PedidosState) => T) {
  return select;
}

export function usePedidos(): PedidosState;
export function usePedidos<T>(selector: (s: PedidosState) => T): T;
export function usePedidos<T>(selector?: (s: PedidosState) => T): unknown {
  const select: (s: PosState) => unknown = selector
    ? (s) => selector(s as unknown as PedidosState)
    : (s) => s;
  return usePos(select);
}

/** Fábrica por scope para tests (tenantId+sucursalId+actorId ya validados). */
export function createPedidosStore(initial: Partial<PedidosState> = {}) {
  const empty: PedidosState = {
    orders: [],
    addLine: async () => {},
    updateNote: async () => {},
    changeQty: async () => {},
    removeLine: async () => {},
    updateLine: async () => {},
    setLinePriority: async () => {},
    sendToKitchen: async () => 0,
    staff: [],
    loaded: false,
    loading: false,
    error: null,
    tenantScope: "",
    ...initial,
  };
  return create<PedidosState>()(() => empty);
}

export type PedidosStore = ReturnType<typeof createPedidosStore>;
