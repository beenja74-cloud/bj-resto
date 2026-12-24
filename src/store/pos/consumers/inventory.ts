import type { DomainEventOf } from "@/contracts/events";
import { supabase } from "@/integrations/supabase/client";
import type { DomainBus } from "@/platform/events/bus";
import { resolvePosScope } from "@/lib/tenant/pos-scope";

import { buildConsumptionPlan, nextStock } from "../logic";
import type { PosGet, PosSet } from "../types";

/**
 * Consumidor de inventario para `cocina.comanda_entregada`.
 *
 * Antes cocina llamaba directo al descuento de stock; ahora cocina sólo
 * publica que la comanda se entregó e inventario decide qué descontar. La
 * regla es la misma: cada descuento queda en `inventory_movements` y el
 * índice único por comanda evita descontar dos veces si se vuelve a marcar
 * como entregada (el insert falla y no se toca el stock).
 *
 * Aislamiento A→B: si el scope actual ya no es el del evento (se cambió de
 * local entre la entrega y el descuento), no se descuenta nada.
 */
export async function consumeDeliveredComanda(
  set: PosSet,
  get: PosGet,
  event: DomainEventOf<"cocina.comanda_entregada">,
): Promise<number> {
  const scope = await resolvePosScope();
  if (scope.tenantId !== event.tenantId || scope.sucursalId !== event.sucursalId) return 0;

  const { recipes, inventory, menu, actor } = get();
  const plan = buildConsumptionPlan(event.payload.lines, { recipes, inventory, menu });
  let applied = 0;

  for (const { inventoryItemId, qty, detail } of plan) {
    const item = get().inventory.find((i) => i.id === inventoryItemId);
    if (!item) continue;
    const stockAfter = nextStock(item.stock, qty);

    // El movimiento se registra primero: si ya existía (comanda repetida) el
    // índice único falla y no se vuelve a tocar el stock.
    const ins = await supabase.from("inventory_movements").insert({
      tenant_id: scope.tenantId,
      sucursal_id: scope.sucursalId,
      inventory_item_id: inventoryItemId,
      delta: -qty,
      stock_after: stockAfter,
      reason: "consumo",
      ticket_id: event.payload.ticketId,
      table_code: event.payload.tableCode,
      detail,
      actor_name: actor?.name ?? null,
    });
    if (ins.error) continue;

    const upd = await supabase
      .from("inventory_items")
      .update({ stock: stockAfter })
      .eq("id", inventoryItemId)
      .eq("tenant_id", scope.tenantId)
      .eq("sucursal_id", scope.sucursalId);
    if (upd.error) continue;

    applied++;
    set({
      inventory: get().inventory.map((i) =>
        i.id === inventoryItemId ? { ...i, stock: stockAfter } : i,
      ),
      movements: [
        {
          id: `local-${event.payload.ticketId}-${inventoryItemId}`,
          inventoryItemId,
          delta: -qty,
          stockAfter,
          reason: "consumo",
          tableCode: event.payload.tableCode,
          detail,
          actorName: actor?.name ?? null,
          createdAt: new Date().toISOString(),
        },
        ...get().movements,
      ].slice(0, 80),
    });
  }
  return applied;
}

/** Registra los consumidores de inventario en el bus. Devuelve la baja. */
export function registerInventoryConsumers(bus: DomainBus, set: PosSet, get: PosGet): () => void {
  return bus.subscribe("cocina.comanda_entregada", async (event) => {
    await consumeDeliveredComanda(set, get, event);
  });
}
