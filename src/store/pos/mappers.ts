import {
  minutesSince,
  topPriority,
  type InventoryItem,
  type InventoryMovement,
  type KitchenStatus,
  type KitchenTicket,
  type MenuCategory,
  type MenuItem,
  type MenuVariant,
  type ModifierOption,
  type Order,
  type OrderLine,
  type Payment,
  type PaymentRecord,
  type Priority,
  type Recipe,
  type RestaurantTable,
  type Section,
  type StaffMember,
  type Station,
  type TableStatus,
  type WaiterMetrics,
} from "@/lib/pos-data";

/**
 * Fila cruda de la base. Se lee con accesores tipados en vez de `any`: si la
 * columna falta o llega con otro tipo, el mapeo cae en el valor por defecto
 * en lugar de propagar `undefined` a la pantalla.
 */
export type DbRow = Record<string, unknown>;

export const str = (v: unknown, fb = ""): string => (v == null ? fb : String(v));
export const strOrNull = (v: unknown): string | null => (v == null ? null : String(v));
export const num = (v: unknown, fb = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
};
export const numOrNull = (v: unknown): number | null => (v == null ? null : num(v));
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export function mapSection(r: DbRow): Section {
  return { id: str(r["id"]), name: str(r["name"]), sort: num(r["sort"]) };
}

export function mapCategory(r: DbRow): MenuCategory {
  return { id: str(r["id"]), name: str(r["name"]), sort: num(r["sort"]) };
}

export function mapTable(r: DbRow): RestaurantTable {
  return {
    id: str(r["id"]),
    code: str(r["code"]),
    sectionId: str(r["section_id"]),
    seats: num(r["seats"]),
    status: str(r["status"], "libre") as TableStatus,
    guests: num(r["guests"]),
    openedMinutes: minutesSince(strOrNull(r["opened_at"])),
    openedAt: strOrNull(r["opened_at"]),
    waiterId: strOrNull(r["waiter_id"]),
    color: strOrNull(r["color"]),
  };
}

export function mapMenu(r: DbRow): MenuItem {
  return {
    id: str(r["id"]),
    name: str(r["name"]),
    categoryId: str(r["category_id"]),
    price: num(r["price"]),
    station: str(r["station"], "cocina") as Station,
    available: Boolean(r["available"]),
    modifiers: list<ModifierOption>(r["modifiers"]),
    imageUrl: strOrNull(r["image_url"]),
    description: strOrNull(r["description"]),
    details: strOrNull(r["details"]),
    variants: list<MenuVariant>(r["variants"]),
    badge: strOrNull(r["badge"]),
  };
}

export function mapInventory(r: DbRow): InventoryItem {
  return {
    id: str(r["id"]),
    name: str(r["name"]),
    area: str(r["area"]) as InventoryItem["area"],
    unit: str(r["unit"]) as InventoryItem["unit"],
    stock: num(r["stock"]),
    min: num(r["min_qty"]),
    par: num(r["par_qty"]),
    imageUrl: strOrNull(r["image_url"]),
  };
}

export function mapMovement(r: DbRow): InventoryMovement {
  return {
    id: str(r["id"]),
    inventoryItemId: str(r["inventory_item_id"]),
    delta: num(r["delta"]),
    stockAfter: numOrNull(r["stock_after"]),
    reason: str(r["reason"], "consumo") as InventoryMovement["reason"],
    tableCode: strOrNull(r["table_code"]),
    detail: strOrNull(r["detail"]),
    actorName: strOrNull(r["actor_name"]),
    createdAt: str(r["created_at"]),
  };
}

export function mapRecipe(r: DbRow): Recipe {
  return {
    id: str(r["id"]),
    itemId: str(r["item_id"]),
    inventoryItemId: str(r["inventory_item_id"]),
    qty: num(r["qty"], 1),
  };
}

export function mapStaff(r: DbRow): StaffMember {
  return {
    id: str(r["id"]),
    name: str(r["name"]),
    role: str(r["role"], "garzon") as StaffMember["role"],
  };
}

export function mapPayment(r: DbRow): Payment {
  return {
    id: str(r["id"]),
    ticket: str(r["ticket"]),
    tableCode: str(r["table_code"]),
    method: str(r["method"]) as Payment["method"],
    amount: num(r["amount"]),
    time: new Date(str(r["created_at"])).toLocaleTimeString("es-CL", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    cashierId: strOrNull(r["cashier_id"]),
    cashierName: strOrNull(r["cashier_name"]),
    waiterId: strOrNull(r["waiter_id"]),
    waiterName: strOrNull(r["waiter_name"]),
    tip: num(r["tip"]),
    discount: num(r["discount"]),
    guests: num(r["guests"]),
    splits: num(r["splits"], 1),
    received: numOrNull(r["received"]),
    change: numOrNull(r["change_given"]),
    note: strOrNull(r["note"]),
    breakdown: list<{ method: string; amount: number }>(r["breakdown"]),
    items: list<NonNullable<Payment["items"]>[number]>(r["items"]),
    receiptNumber: numOrNull(r["receipt_number"]),
    createdAt: strOrNull(r["created_at"]),
    voidedAt: strOrNull(r["voided_at"]),
    voidReason: strOrNull(r["void_reason"]),
    voidedByName: strOrNull(r["voided_by_name"]),
  };
}

export function mapPaymentRecord(r: DbRow): PaymentRecord {
  return {
    id: str(r["id"]),
    ticket: str(r["ticket"]),
    tableCode: str(r["table_code"]),
    method: str(r["method"]) as PaymentRecord["method"],
    amount: num(r["amount"]),
    tip: num(r["tip"]),
    guests: num(r["guests"]),
    serviceMinutes: numOrNull(r["service_minutes"]),
    waiterId: strOrNull(r["waiter_id"]),
    waiterName: strOrNull(r["waiter_name"]),
    cashierId: strOrNull(r["cashier_id"]),
    createdAt: str(r["created_at"]),
    voidedAt: strOrNull(r["voided_at"]),
  };
}

export function mapWaiterMetrics(r: DbRow): WaiterMetrics {
  return {
    waiterId: str(r["waiter_id"]),
    name: str(r["name"], "Garzón"),
    mesas: num(r["mesas"]),
    ventas: num(r["ventas"]),
    propinas: num(r["propinas"]),
    comensales: num(r["comensales"]),
    ticketPromedio: num(r["ticket_promedio"]),
    minutosPromedio: numOrNull(r["minutos_promedio"]),
    minutosMinimo: numOrNull(r["minutos_minimo"]),
    minutosMaximo: numOrNull(r["minutos_maximo"]),
    propinaPorcentaje: num(r["propina_porcentaje"]),
  };
}

function mapOrderLine(l: DbRow): OrderLine {
  return {
    id: str(l["id"]),
    clientKey: strOrNull(l["client_key"]),
    itemId: str(l["item_id"]),
    name: str(l["name"]),
    qty: num(l["qty"]),
    unitPrice: num(l["unit_price"]),
    modifiers: list<ModifierOption>(l["modifiers"]),
    note: strOrNull(l["note"]),
    sent: Boolean(l["sent"]),
    createdAt: strOrNull(l["created_at"]),
    sentAt: strOrNull(l["sent_at"]),
    priority: str(l["priority"], "normal") as Priority,
    seat: numOrNull(l["seat"]),
    imageUrl: strOrNull(l["image_url"]),
  };
}

/** Une pedidos con sus líneas (vienen en dos consultas distintas). */
export function mapOrders(orderRows: DbRow[], lineRows: DbRow[]): Order[] {
  return orderRows.map((o) => ({
    id: str(o["id"]),
    tableId: str(o["table_id"]),
    ticket: str(o["ticket"]),
    note: strOrNull(o["notes"]),
    waiterId: strOrNull(o["waiter_id"]),
    waiterName: strOrNull(o["waiter_name"]),
    lines: lineRows.filter((l) => str(l["order_id"]) === str(o["id"])).map(mapOrderLine),
  }));
}

/** Comandas de cocina, con el garzón resuelto desde el pedido. */
export function mapTicket(t: DbRow, orders: Order[]): KitchenTicket {
  const order = orders.find((o) => o.id === strOrNull(t["order_id"]));
  const lines = list<KitchenTicket["lines"][number]>(t["lines"]);
  return {
    id: str(t["id"]),
    tableCode: str(t["table_code"]),
    station: str(t["station"], "cocina") as Station,
    status: str(t["status"], "pendiente") as KitchenStatus,
    minutes: minutesSince(strOrNull(t["created_at"])),
    createdAt: strOrNull(t["created_at"]),
    orderId: strOrNull(t["order_id"]),
    waiterName: order?.waiterName ?? null,
    waiterId: order?.waiterId ?? null,
    deliveredAt: strOrNull(t["delivered_at"]),
    deliveredByName: strOrNull(t["delivered_by_name"]),
    priority: (strOrNull(t["priority"]) ?? topPriority(lines.map((l) => l.priority))) as Priority,
    alertNote: strOrNull(t["alert_note"]),
    lines,
  };
}
