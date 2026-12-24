import { createCartaService, menuItemPatchToRow } from "@/lib/services/carta-service";
import { getTenantContext } from "@/lib/tenant/context";
import type { MenuItem } from "@/lib/pos-data";

import { emitPosEvent } from "../events";
import { fail } from "../helpers";
import type { MenuSlice, PosSlice } from "../types";

/**
 * Carta: categorías y productos (precio, foto, disponibilidad).
 *
 * Todas las escrituras pasan por `carta-service` (scope de servidor forzado,
 * validación de montos y tolerancia a migraciones de carta pendientes). El
 * slice sólo refleja el resultado: actualización optimista con reversión si
 * la base rechaza el cambio, y evento `carta.disponibilidad_cambiada` cuando
 * un producto se agota o vuelve.
 */
const carta = () => createCartaService(getTenantContext());

/** Revierte sólo los campos que siguen con el valor optimista (no pisa ediciones posteriores). */
export function revertMenuPatch(
  current: MenuItem,
  previous: MenuItem,
  patch: Partial<MenuItem>,
): MenuItem {
  const next = { ...current } as Record<string, unknown>;
  const cur = current as unknown as Record<string, unknown>;
  const prev = previous as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (cur[k] === v) next[k] = prev[k];
  }
  return next as unknown as MenuItem;
}

export const createMenuSlice: PosSlice<MenuSlice> = (set, get) => ({
  categories: [],
  menu: [],

  createCategory: async (name) => {
    fail((await carta().crearCategoria({ name, sort: get().categories.length + 1 })).error);
    await get().load();
  },

  deleteCategory: async (id) => {
    fail((await carta().eliminarCategoria(id)).error);
    await get().load();
  },

  createMenuItem: async ({ name, categoryId, price, station, modifiers }) => {
    fail(
      (
        await carta().crearProducto({
          name,
          category_id: categoryId || null,
          price,
          station,
          modifiers: modifiers ?? [],
        })
      ).error,
    );
    await get().load();
  },

  updateMenuItem: async (id, patch) => {
    // Valida antes de tocar la pantalla: un precio inválido no se refleja.
    const row = menuItemPatchToRow(patch);
    const previous = get().menu.find((m) => m.id === id);
    set((s) => ({ menu: s.menu.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
    const res = await carta().actualizarProductoTolerante(id, row);
    if (res.error) {
      if (previous) {
        set((s) => ({
          menu: s.menu.map((m) => (m.id === id ? revertMenuPatch(m, previous, patch) : m)),
        }));
      }
      fail(res.error);
      return;
    }
    if (
      previous &&
      patch.available !== undefined &&
      patch.available !== previous.available &&
      previous.name
    ) {
      void emitPosEvent({
        type: "carta.disponibilidad_cambiada",
        payload: { itemId: id, name: previous.name, available: patch.available },
      });
    }
  },

  deleteMenuItem: async (id) => {
    fail((await carta().eliminarProducto(id)).error);
    set((s) => ({ menu: s.menu.filter((m) => m.id !== id) }));
  },

  toggleAvailability: async (itemId) => {
    const item = get().menu.find((m) => m.id === itemId);
    if (!item) return;
    await get().updateMenuItem(itemId, { available: !item.available });
  },

  updateMenuPrice: async (itemId, price) => {
    await get().updateMenuItem(itemId, { price });
  },
});
