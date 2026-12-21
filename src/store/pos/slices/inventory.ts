import { supabase } from "@/integrations/supabase/client";
import { normalizeInventoryImageUrl } from "@/lib/inventory-image";
import { resolvePosScope } from "@/lib/tenant/pos-scope";

import { fail, softUpdate } from "../helpers";
import { str } from "../mappers";
import type { InventorySlice, PosSlice } from "../types";

/** Inventario: insumos, bitácora de stock y recetas. */
export const createInventorySlice: PosSlice<InventorySlice> = (set, get) => ({
  inventory: [],
  movements: [],
  recipes: [],

  createInventoryItem: async (input) => {
    const scope = await resolvePosScope();
    const base = {
      name: input.name,
      area: input.area,
      unit: input.unit,
      stock: input.stock,
      min_qty: input.min,
      par_qty: input.par,
    };
    const imageUrl = normalizeInventoryImageUrl(input.imageUrl);
    if (input.imageUrl && !imageUrl) {
      throw new Error("El enlace de imagen no es válido.");
    }
    fail(
      (
        await supabase.from("inventory_items").insert({
          ...base,
          image_url: imageUrl,
          tenant_id: scope.tenantId,
          sucursal_id: scope.sucursalId,
        })
      ).error,
    );
    await get().load();
  },

  updateInventoryItem: async (id, patch) => {
    const scope = await resolvePosScope();
    const row: Record<string, unknown> = {};
    if (patch.name !== undefined) row["name"] = patch.name;
    if (patch.area !== undefined) row["area"] = patch.area;
    if (patch.unit !== undefined) row["unit"] = patch.unit;
    if (patch.stock !== undefined) row["stock"] = patch.stock;
    if (patch.min !== undefined) row["min_qty"] = patch.min;
    if (patch.par !== undefined) row["par_qty"] = patch.par;
    if (patch.imageUrl !== undefined) {
      const imageUrl = normalizeInventoryImageUrl(patch.imageUrl);
      if (patch.imageUrl && !imageUrl) throw new Error("El enlace de imagen no es válido.");
      row["image_url"] = imageUrl;
    }
    set((s) => ({ inventory: s.inventory.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
    await softUpdate("inventory_items", row, ["image_url"], { column: "id", value: id }, scope);
  },

  deleteInventoryItem: async (id) => {
    const scope = await resolvePosScope();
    fail(
      (
        await supabase
          .from("inventory_items")
          .delete()
          .eq("id", id)
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
      ).error,
    );
    set((s) => ({ inventory: s.inventory.filter((i) => i.id !== id) }));
  },

  adjustStock: async (itemId, delta) => {
    const scope = await resolvePosScope();
    const item = get().inventory.find((i) => i.id === itemId);
    if (!item) return;
    const stockAfter = Math.max(0, item.stock + delta);
    await get().updateInventoryItem(itemId, { stock: stockAfter });
    // Los ajustes manuales también quedan en la bitácora del inventario.
    const actor = get().actor;
    await supabase.from("inventory_movements").insert({
      tenant_id: scope.tenantId,
      sucursal_id: scope.sucursalId,
      inventory_item_id: itemId,
      delta,
      stock_after: stockAfter,
      reason: "ajuste",
      detail: "Ajuste manual",
      actor_name: actor?.name ?? null,
    });
    set({
      movements: [
        {
          id: `local-adj-${itemId}-${Date.now()}`,
          inventoryItemId: itemId,
          delta,
          stockAfter,
          reason: "ajuste",
          tableCode: null,
          detail: "Ajuste manual",
          actorName: actor?.name ?? null,
          createdAt: new Date().toISOString(),
        },
        ...get().movements,
      ].slice(0, 80),
    });
  },

  /* --------------------------------------------------------- recetas */
  setRecipe: async (itemId, inventoryItemId, qty) => {
    const value = Math.max(0, qty);
    const existing = get().recipes.find(
      (r) => r.itemId === itemId && r.inventoryItemId === inventoryItemId,
    );
    if (value === 0) {
      if (existing) await get().removeRecipe(existing.id);
      return;
    }
    if (existing) {
      const scope = await resolvePosScope();
      fail(
        (
          await supabase
            .from("menu_item_recipes")
            .update({ qty: value })
            .eq("id", existing.id)
            .eq("tenant_id", scope.tenantId)
            .eq("sucursal_id", scope.sucursalId)
        ).error,
      );
      set({
        recipes: get().recipes.map((r) => (r.id === existing.id ? { ...r, qty: value } : r)),
      });
      return;
    }
    const scope = await resolvePosScope();
    const res = await supabase
      .from("menu_item_recipes")
      .insert({
        item_id: itemId,
        inventory_item_id: inventoryItemId,
        qty: value,
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
      })
      .select()
      .single();
    fail(res.error);
    set({
      recipes: [
        ...get().recipes,
        {
          id: str((res.data as Record<string, unknown> | null)?.["id"]),
          itemId,
          inventoryItemId,
          qty: value,
        },
      ],
    });
  },

  removeRecipe: async (id) => {
    const scope = await resolvePosScope();
    fail(
      (
        await supabase
          .from("menu_item_recipes")
          .delete()
          .eq("id", id)
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
      ).error,
    );
    set({ recipes: get().recipes.filter((r) => r.id !== id) });
  },
});
