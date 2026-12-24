import type {
  InventoryItem,
  KitchenTicket,
  MenuItem,
  OrderLine,
  Priority,
  Recipe,
  RestaurantTable,
  StaffMember,
  Station,
} from "@/lib/pos-data";

/**
 * Lógica de negocio pura del POS.
 *
 * Vive aparte de las llamadas a la base para poder probarla sola: son los
 * cálculos que mueven stock y plata, donde un error se paga caro.
 */

/* --------------------------------------------------------- balanceo de mesas */

export interface TableAssignment {
  id: string;
  waiterId: string;
}

/**
 * Reparte las mesas sin garzón entre el personal activo, dándole cada mesa al
 * que menos mesas tiene en ese momento.
 */
export function planAutoBalance(
  tables: Pick<RestaurantTable, "id" | "waiterId" | "status">[],
  staff: Pick<StaffMember, "id" | "role">[],
): TableAssignment[] {
  const garzones = staff.filter(
    (s) => s.role === "garzon" || s.role === "admin" || s.role === "encargado",
  );
  if (garzones.length === 0) throw new Error("No hay garzones activos para repartir");

  const load: Record<string, number> = Object.fromEntries(garzones.map((g) => [g.id, 0]));
  for (const t of tables) {
    if (t.waiterId && t.waiterId in load && t.status !== "libre") load[t.waiterId]! += 1;
  }

  const pendientes = tables.filter((t) => !t.waiterId || !(t.waiterId in load));
  const updates: TableAssignment[] = [];
  for (const t of pendientes) {
    const target = garzones.reduce((a, b) => (load[a.id]! <= load[b.id]! ? a : b));
    load[target.id]! += 1;
    updates.push({ id: t.id, waiterId: target.id });
  }
  return updates;
}

/* ------------------------------------------------------- consumo de insumos */

export interface ConsumptionEntry {
  inventoryItemId: string;
  qty: number;
  detail: string;
}

/**
 * Insumos que descuenta una comanda entregada.
 *
 * - Usa la receta del producto (`menu_item_recipes`).
 * - Si el producto no tiene receta pero existe un insumo con el mismo nombre
 *   (típico en bebidas), descuenta 1 por unidad.
 */
export function buildConsumptionPlan(
  lines: KitchenTicket["lines"],
  input: {
    recipes: Pick<Recipe, "itemId" | "inventoryItemId" | "qty">[];
    inventory: Pick<InventoryItem, "id" | "name">[];
    menu: Pick<MenuItem, "id" | "name">[];
  },
): ConsumptionEntry[] {
  const plan = new Map<string, { qty: number; details: string[] }>();

  for (const line of lines) {
    const qty = Number(line.qty) || 0;
    if (qty <= 0) continue;
    const itemId = line.itemId ?? input.menu.find((m) => m.name === line.name)?.id ?? null;
    const rows = itemId ? input.recipes.filter((r) => r.itemId === itemId) : [];
    const targets: { inventoryItemId: string; qty: number }[] = rows.length
      ? rows.map((r) => ({ inventoryItemId: r.inventoryItemId, qty: (Number(r.qty) || 0) * qty }))
      : (() => {
          const match = input.inventory.find(
            (i) => i.name.trim().toLowerCase() === line.name.trim().toLowerCase(),
          );
          return match ? [{ inventoryItemId: match.id, qty }] : [];
        })();

    for (const t of targets) {
      if (t.qty <= 0) continue;
      const current = plan.get(t.inventoryItemId) ?? { qty: 0, details: [] };
      current.qty += t.qty;
      current.details.push(`${line.qty}× ${line.name}`);
      plan.set(t.inventoryItemId, current);
    }
  }

  return [...plan].map(([inventoryItemId, { qty, details }]) => ({
    inventoryItemId,
    qty,
    detail: details.join(", "),
  }));
}

/** Stock resultante tras descontar, sin decimales fantasma ni negativos. */
export function nextStock(current: number, consumed: number): number {
  return Math.max(0, Math.round((current - consumed) * 1000) / 1000);
}

/* --------------------------------------------------------------- cocina */

/** Agrupa las líneas pendientes por estación (cocina / barra). */
export function groupByStation(
  lines: OrderLine[],
  menu: Pick<MenuItem, "id" | "station">[],
): Record<Station, OrderLine[]> {
  const byStation = {} as Record<Station, OrderLine[]>;
  for (const line of lines) {
    const station = menu.find((m) => m.id === line.itemId)?.station ?? "cocina";
    byStation[station] = [...(byStation[station] ?? []), line];
  }
  return byStation;
}

/** Serializa una línea de pedido sin perder la correlación entre id y client_key. */
export function toKitchenTicketLine(
  line: OrderLine,
  imageUrl: string | null,
  sentAt: string,
): KitchenTicket["lines"][number] {
  const modifiers = line.modifiers.map((modifier) => modifier.name).join(", ");
  return {
    orderLineId: line.id,
    orderLineClientKey: line.clientKey || line.id,
    name: line.name,
    qty: line.qty,
    note: [modifiers, line.note?.trim()].filter(Boolean).join(" · ") || null,
    priority: line.priority ?? "normal",
    seat: line.seat ?? null,
    imageUrl,
    itemId: line.itemId || null,
    addedAt: line.createdAt ?? null,
    sentAt,
  };
}

/* ----------------------------------------------------------------- caja */

export interface Charge {
  method: string;
  amount: number;
}

/**
 * Tramos del cobro: el pago mixto manda; si no hay desglose, es un solo tramo
 * con el método elegido. Siempre en pesos enteros.
 */
export function normalizeCharges(
  method: string,
  amount: number,
  breakdown: Charge[] | undefined,
): Charge[] {
  const source = breakdown?.length ? breakdown : [{ method, amount }];
  return source.map((c) => ({ method: c.method, amount: Math.round(c.amount) }));
}

/** ¿El cobro incluye algún medio electrónico (tarjeta/transferencia)? */
export function hasElectronicCharge(charges: Charge[]): boolean {
  return charges.some((c) => c.method !== "efectivo");
}

/** Prioridad efectiva de una comanda a partir de sus líneas. */
export function ticketPriorityOf(lines: { priority?: Priority | null }[]): Priority {
  const weight: Record<Priority, number> = {
    urgente: 4,
    alergia: 3,
    primero: 2,
    normal: 1,
    espera: 0,
  };
  return lines
    .map((l) => l.priority ?? "normal")
    .reduce<Priority>((a, b) => (weight[a] >= weight[b] ? a : b), "normal");
}
