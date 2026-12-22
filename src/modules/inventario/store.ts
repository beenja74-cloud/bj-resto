import { create } from "zustand";
import { usePos } from "@/store/pos-store";
import type { PosState } from "@/store/pos/types";

/**
 * Motor inventario (Fase 2/5 — estado de UI por motor/scope).
 *
 * Superficie mínima sobre el slice `inventory`: insumos, bitácora de
 * movimientos y recetas (consumo por plato), más estado de carga común.
 * Sin reglas duplicadas: el slice sigue siendo la única implementación
 * (CRUD con scope resuelto en servidor, `adjustStock` con bitácora y
 * `setRecipe`/`removeRecipe` sobre `menu_item_recipes`). Al cambiar de
 * tenant/sucursal, `usePos` se vacía (incluye inventory/movements/recipes)
 * y este hook deja de resolver datos del scope anterior.
 *
 * Frontera con carta: este motor NO expone `menu`. La ruta de inventario
 * lee los productos para el selector de recetas desde `useCarta`
 * (`src/modules/carta/store.ts`); la receta guarda sólo `itemId` +
 * `inventoryItemId` + `qty`, sin importar internals de carta.
 *
 * Política offline (decisión Fase 5): inventario es **sólo online**. No hay
 * kinds de inventario en el coordinador offline (`src/contracts/offline.ts`)
 * y no se crean en este lote: `adjustStock` hace lectura-modificación-
 * escritura sobre el stock, sin llave de idempotencia ni RPC atómico de
 * ajuste, así que un reintento offline podría duplicar o perder movimientos.
 * El consumo al entregar en cocina ya es online y queda protegido por el
 * índice único por comanda en `inventory_movements`. Un comando offline de
 * inventario requiere antes RPC atómico + idempotencia en servidor.
 *
 * Proveedores/compras (decisión Fase 5): fuera de este lote. Las tablas
 * `inventory_suppliers`/`inventory_purchases`/entregas y sus RPC ya existen
 * en migraciones, pero `InventorySuppliersPanel` consulta Supabase directo.
 * Este hook no expone proveedores ni compras; incorporarlos exige superficie
 * propia y su ruta de migración separada, sin mezclarlos con insumos/recetas.
 *
 * Diseño de ejecución detallado (proveedores/compras sobre los RPC
 * existentes sin SQL nuevo + RPC atómico `inventory_adjust_stock` con
 * `idempotency_key`): ver «Diseño listo para ejecutar» en la Fase 5 de
 * `docs/PLAN-ESCALAMIENTO-MODULAR.md`.
 */
export type InventarioState = Pick<
  PosState,
  | "inventory"
  | "movements"
  | "recipes"
  | "loaded"
  | "loading"
  | "tenantScope"
  | "createInventoryItem"
  | "updateInventoryItem"
  | "deleteInventoryItem"
  | "adjustStock"
  | "setRecipe"
  | "removeRecipe"
  | "load"
>;

/** Selector tipado: úsalo con un campo concreto para evitar re-renders. */
export function inventarioSelector<T>(select: (s: InventarioState) => T) {
  return select;
}

export function useInventario(): InventarioState;
export function useInventario<T>(selector: (s: InventarioState) => T): T;
export function useInventario<T>(selector?: (s: InventarioState) => T): unknown {
  const select: (s: PosState) => unknown = selector
    ? (s) => selector(s as unknown as InventarioState)
    : (s) => s;
  return usePos(select);
}

/** Fábrica por scope para tests (tenantId+sucursalId+actorId ya validados). */
export function createInventarioStore(initial: Partial<InventarioState> = {}) {
  const empty: InventarioState = {
    inventory: [],
    movements: [],
    recipes: [],
    loaded: false,
    loading: false,
    tenantScope: "",
    createInventoryItem: async () => {},
    updateInventoryItem: async () => {},
    deleteInventoryItem: async () => {},
    adjustStock: async () => {},
    setRecipe: async () => {},
    removeRecipe: async () => {},
    load: async () => {},
    ...initial,
  };
  return create<InventarioState>()(() => empty);
}

export type InventarioStore = ReturnType<typeof createInventarioStore>;
