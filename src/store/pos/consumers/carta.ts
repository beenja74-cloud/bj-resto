import type { DomainEventOf } from "@/contracts/events";
import type { Order, RestaurantTable } from "@/lib/pos-data";
import type { DomainBus } from "@/platform/events/bus";
import { resolvePosScope } from "@/lib/tenant/pos-scope";
import { toast } from "sonner";

import type { PosGet } from "../types";

/**
 * Consumidor de carta para `carta.disponibilidad_cambiada`.
 *
 * Cuando un producto se agota, quien lo marcó ve qué mesas todavía lo tienen
 * sin enviar a cocina, para avisar al garzón antes de que salga la comanda.
 * Sólo avisa: no anula líneas ni toca montos (eso lo decide una persona).
 * Aislamiento A→B: si el local cambió desde el evento, no avisa.
 */
export interface MesaConAgotado {
  tableId: string;
  tableCode: string;
  qty: number;
}

/** Mesas con líneas aún no enviadas del producto (puro, para pruebas). */
export function pendingLinesForItem(
  itemId: string,
  orders: Order[],
  tables: Pick<RestaurantTable, "id" | "code">[],
): MesaConAgotado[] {
  const out: MesaConAgotado[] = [];
  for (const o of orders) {
    const qty = o.lines
      .filter((l) => l.itemId === itemId && !l.sent)
      .reduce((n, l) => n + (Number(l.qty) || 0), 0);
    if (qty <= 0) continue;
    const code = tables.find((t) => t.id === o.tableId)?.code ?? "?";
    out.push({ tableId: o.tableId, tableCode: code, qty });
  }
  return out.sort((a, b) => a.tableCode.localeCompare(b.tableCode));
}

/** Texto del aviso; `null` si no hay nada pendiente o el producto volvió. */
export function soldOutNotice(name: string, mesas: MesaConAgotado[]): string | null {
  if (mesas.length === 0) return null;
  const lista = mesas.map((m) => `${m.tableCode} (${m.qty})`).join(", ");
  const sujeto = mesas.length === 1 ? "La mesa" : "Las mesas";
  return `${name} se agotó. ${sujeto} ${lista} lo tiene${mesas.length === 1 ? "" : "n"} sin enviar a cocina: avisa al garzón para cambiarlo.`;
}

export async function consumeAvailabilityChanged(
  get: PosGet,
  event: DomainEventOf<"carta.disponibilidad_cambiada">,
  notify: (msg: string) => void = (msg) => toast.warning(msg, { duration: 10_000 }),
): Promise<MesaConAgotado[]> {
  if (event.payload.available) return [];
  const scope = await resolvePosScope();
  if (scope.tenantId !== event.tenantId || scope.sucursalId !== event.sucursalId) return [];
  const { orders, tables } = get();
  const mesas = pendingLinesForItem(event.payload.itemId, orders, tables);
  const msg = soldOutNotice(event.payload.name, mesas);
  if (msg) notify(msg);
  return mesas;
}

export function registerCartaConsumers(bus: DomainBus, get: PosGet): () => void {
  return bus.subscribe("carta.disponibilidad_cambiada", async (event) => {
    await consumeAvailabilityChanged(get, event);
  });
}
