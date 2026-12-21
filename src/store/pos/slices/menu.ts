import { supabase } from "@/integrations/supabase/client";
import { resolvePosScope } from "@/lib/tenant/pos-scope";

import { fail } from "../helpers";
import type { MenuSlice, PosSlice } from "../types";

/** Carta: categorías y productos (precio, foto, disponibilidad). */
export const createMenuSlice: PosSlice<MenuSlice> = (set, get) => ({
  categories: [],
  menu: [],

  createCategory: async (name) => {
    const scope = await resolvePosScope();
    fail(
      (
        await supabase.from("menu_categories").insert({
          name,
          sort: get().categories.length + 1,
          tenant_id: scope.tenantId,
          sucursal_id: scope.sucursalId,
        })
      ).error,
    );
    await get().load();
  },

  deleteCategory: async (id) => {
    const scope = await resolvePosScope();
    fail(
      (
        await supabase
          .from("menu_categories")
          .delete()
          .eq("id", id)
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
      ).error,
    );
    await get().load();
  },

  createMenuItem: async ({ name, categoryId, price, station, modifiers }) => {
    const scope = await resolvePosScope();
    fail(
      (
        await supabase.from("menu_items").insert({
          name,
          category_id: categoryId || null,
          price,
          station,
          modifiers: modifiers ?? [],
          tenant_id: scope.tenantId,
          sucursal_id: scope.sucursalId,
        })
      ).error,
    );
    await get().load();
  },

  updateMenuItem: async (id, patch) => {
    const scope = await resolvePosScope();
    const row: Record<string, unknown> = {};
    if (patch.name !== undefined) row["name"] = patch.name;
    if (patch.categoryId !== undefined) row["category_id"] = patch.categoryId || null;
    if (patch.price !== undefined) row["price"] = patch.price;
    if (patch.station !== undefined) row["station"] = patch.station;
    if (patch.available !== undefined) row["available"] = patch.available;
    if (patch.modifiers !== undefined) row["modifiers"] = patch.modifiers;
    if (patch.imageUrl !== undefined) row["image_url"] = patch.imageUrl || null;
    if (patch.description !== undefined) row["description"] = patch.description || null;
    if (patch.details !== undefined) row["details"] = patch.details || null;
    if (patch.variants !== undefined) row["variants"] = patch.variants ?? [];
    if (patch.badge !== undefined) row["badge"] = patch.badge || null;

    set((s) => ({ menu: s.menu.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
    const res = await supabase
      .from("menu_items")
      .update(row)
      .eq("id", id)
      .eq("tenant_id", scope.tenantId)
      .eq("sucursal_id", scope.sucursalId);
    if (res.error && /details|variants|badge|schema cache/i.test(res.error.message)) {
      // Base con una migración canónica de carta aún pendiente: se guarda lo demás.
      const { details: _d, variants: _v, badge: _b, ...rest } = row;
      if (Object.keys(rest).length === 0) {
        throw new Error(
          "Falta aplicar las migraciones canónicas de carta en supabase/migrations para guardar detalles, variaciones y sellos.",
        );
      }
      fail(
        (
          await supabase
            .from("menu_items")
            .update(rest)
            .eq("id", id)
            .eq("tenant_id", scope.tenantId)
            .eq("sucursal_id", scope.sucursalId)
        ).error,
      );
      return;
    }
    fail(res.error);
  },

  deleteMenuItem: async (id) => {
    const scope = await resolvePosScope();
    fail(
      (
        await supabase
          .from("menu_items")
          .delete()
          .eq("id", id)
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
      ).error,
    );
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
