import type { AppRole } from "@/lib/access";
export type TableStatus = "libre" | "ocupada" | "por_pagar";
export type KitchenStatus = "pendiente" | "preparando" | "listo" | "entregado";
export type Station = "cocina" | "barra";

/** Alertas que garzón o cocina pueden poner sobre una línea o comanda. */
export type Priority = "normal" | "urgente" | "primero" | "alergia" | "espera";

export const PRIORITIES: { key: Priority; label: string; short: string; cls: string }[] = [
  { key: "normal", label: "Normal", short: "Normal", cls: "bg-card" },
  { key: "urgente", label: "Urgente", short: "URGENTE", cls: "bg-coral text-coral-foreground" },
  { key: "primero", label: "Sacar primero", short: "1º", cls: "bg-butter" },
  {
    key: "alergia",
    label: "Alergia / cuidado",
    short: "ALERGIA",
    cls: "bg-coral text-coral-foreground",
  },
  { key: "espera", label: "Esperar aviso", short: "ESPERA", cls: "bg-ink/15" },
];

export const PRIORITY_LABEL: Record<Priority, string> = {
  normal: "Normal",
  urgente: "Urgente",
  primero: "Sacar primero",
  alergia: "Alergia / cuidado",
  espera: "Esperar aviso",
};

const PRIORITY_WEIGHT: Record<Priority, number> = {
  urgente: 4,
  alergia: 3,
  primero: 2,
  normal: 1,
  espera: 0,
};

export function topPriority(list: (Priority | undefined | null)[]): Priority {
  return list
    .map((p) => p ?? "normal")
    .reduce<Priority>((a, b) => (PRIORITY_WEIGHT[a] >= PRIORITY_WEIGHT[b] ? a : b), "normal");
}

export function priorityStyle(p: Priority): string {
  return PRIORITIES.find((x) => x.key === p)?.cls ?? "bg-card";
}

export interface Section {
  id: string;
  name: string;
  sort: number;
}

export interface RestaurantTable {
  id: string;
  code: string;
  sectionId: string;
  seats: number;
  status: TableStatus;
  guests: number;
  openedMinutes: number;
  openedAt: string | null;
  waiterId: string | null;
  /** Clave de color elegida por el admin para diferenciar la mesa (ver TABLE_COLORS). */
  color: string | null;
}

/** Paleta de colores disponibles para rotular las mesas del salón. */
export const TABLE_COLORS = [
  {
    id: "butter",
    label: "Amarillo",
    swatch: "bg-butter",
    tile: "bg-butter text-butter-foreground",
  },
  { id: "coral", label: "Coral", swatch: "bg-coral", tile: "bg-coral text-coral-foreground" },
  { id: "lime", label: "Verde", swatch: "bg-lime", tile: "bg-lime text-lime-foreground" },
  { id: "sky", label: "Celeste", swatch: "bg-sky", tile: "bg-sky text-sky-foreground" },
  { id: "lila", label: "Lila", swatch: "bg-lila", tile: "bg-lila text-lila-foreground" },
] as const;

export type TableColorId = (typeof TABLE_COLORS)[number]["id"];

export function tableColorStyle(color: string | null | undefined) {
  return TABLE_COLORS.find((c) => c.id === color) ?? null;
}

export interface StaffMember {
  id: string;
  name: string;
  role: AppRole;
}

export interface ModifierOption {
  id: string;
  name: string;
  price: number;
}

/**
 * Variación del plato para la carta pública: media porción, tamaño grande,
 * agregado de proteína… Cada una con su propio precio.
 */
export interface MenuVariant {
  id: string;
  name: string;
  price: number;
  note?: string | null;
}

export interface MenuItem {
  id: string;
  name: string;
  categoryId: string;
  price: number;
  station: Station;
  available: boolean;
  modifiers: ModifierOption[];
  imageUrl: string | null;
  description: string | null;
  /** Detalle largo del plato (ingredientes, preparación, alérgenos). */
  details: string | null;
  /** Variaciones con precio propio que se muestran en la carta. */
  variants: MenuVariant[];
  /** Sello dulce en la carta pública (chef, top, nuevo, veggie, picante). */
  badge: string | null;
}

export interface MenuCategory {
  id: string;
  name: string;
  sort: number;
}

export interface OrderLine {
  id: string;
  /** Clave de creación del equipo; puede diferir del ID asignado por el servidor. */
  clientKey?: string | null;
  itemId: string;
  name: string;
  qty: number;
  unitPrice: number;
  modifiers: ModifierOption[];
  /** Instrucción libre para esta línea; cocina la recibe junto al producto. */
  note?: string | null;
  sent: boolean;
  createdAt: string | null;
  sentAt: string | null;
  priority: Priority;
  /** Comensal (silla) que pidió esta línea. */
  seat?: number | null;
  imageUrl?: string | null;
}

export interface Order {
  id: string;
  tableId: string;
  ticket: string;
  /** Instrucción libre del cliente, distinta de una línea de producto. */
  note?: string | null;
  lines: OrderLine[];
  waiterId: string | null;
  waiterName: string | null;
}

export interface KitchenTicket {
  id: string;
  tableCode: string;
  station: Station;
  status: KitchenStatus;
  minutes: number;
  priority: Priority;
  alertNote: string | null;
  /** Pedido al que pertenece: permite ligar cocina ↔ garzón en vivo. */
  orderId?: string | null;
  /** Garzón responsable de la mesa (resuelto desde el pedido). */
  waiterName?: string | null;
  waiterId?: string | null;
  /** Entrega confirmada por el garzón: base del cálculo de tiempos. */
  deliveredAt?: string | null;
  deliveredByName?: string | null;
  /** Momento en que se envió la comanda (para el detalle de tiempos). */
  createdAt: string | null;

  lines: {
    /** ID de order_lines conservado al enviar la línea a cocina. */
    orderLineId?: string | null | undefined;
    /** client_key de order_lines, útil si el ID local colisionó en el servidor. */
    orderLineClientKey?: string | null | undefined;
    name: string;
    qty: number;
    note?: string | null | undefined;
    priority?: Priority | undefined;
    seat?: number | null | undefined;
    imageUrl?: string | null | undefined;
    /** Producto de la carta, para descontar insumos al entregar. */
    itemId?: string | null | undefined;
    /** Cuándo se agregó la línea a la mesa y cuándo se envió a cocina. */
    addedAt?: string | null | undefined;
    sentAt?: string | null | undefined;
    /** Entrega parcial: a veces el postre o la bebida llega antes del fondo. */
    deliveredAt?: string | null | undefined;
    deliveredByName?: string | null | undefined;
  }[];
}

/** Cuánto insumo consume un producto de la carta (receta). */
export interface Recipe {
  id: string;
  itemId: string;
  inventoryItemId: string;
  qty: number;
}

/** Bitácora de stock: cada descuento o ajuste queda registrado. */
export interface InventoryMovement {
  id: string;
  inventoryItemId: string;
  delta: number;
  stockAfter: number | null;
  reason: string;
  tableCode: string | null;
  detail: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  area: string;
  unit: string;
  stock: number;
  min: number;
  par: number;
  /** Link opcional a una foto del insumo. */
  imageUrl?: string | null;
}

export interface Payment {
  id: string;
  ticket: string;
  tableCode: string;
  method: "efectivo" | "tarjeta" | "transferencia";
  amount: number;
  time: string;
  cashierId: string | null;
  cashierName: string | null;
  waiterId: string | null;
  /** Detalle del cobro (para reimprimir la boleta y auditar la caja). */
  waiterName?: string | null;
  tip?: number;
  discount?: number;
  guests?: number;
  splits?: number;
  received?: number | null;
  change?: number | null;
  note?: string | null;
  /** Tramos del pago mixto: [{ method, amount }]. */
  breakdown?: { method: string; amount: number }[];
  /** Foto del consumo al momento de cobrar (reimpresión de boleta). */
  items?: {
    qty: number;
    name: string;
    note?: string | null;
    seat?: number | null;
    total: number;
  }[];
  receiptNumber?: number | null;
  createdAt?: string | null;
  /** Cobro tomado sin internet: aún está en la cola por enviar al servidor. */
  pendingSync?: boolean;
  /**
   * Cobro electrónico (tarjeta/transferencia) tomado sin internet: el POS de
   * tarjeta usa su propia señal, así que hay que confirmarlo a mano en el
   * cierre contra el comprobante o el portal del banco.
   */
  needsReview?: boolean;
  /** Cobro anulado: se muestra tachado y no suma en caja ni en métricas. */
  voidedAt?: string | null;
  voidReason?: string | null;
  voidedByName?: string | null;
}

/** Marca de revisión que viaja en la nota del cobro (sobrevive a la sincronización). */
export const REVIEW_TAG = "REVISAR-OFFLINE";

/** ¿Este cobro quedó marcado para revisión manual en el cierre? */
export function needsManualReview(p: { note?: string | null; needsReview?: boolean }): boolean {
  if (p.needsReview) return true;
  return (p.note ?? "").includes(REVIEW_TAG);
}

export function formatCLP(value: number): string {
  return `$${Math.round(value).toLocaleString("es-CL")}`;
}

export function lineTotal(line: OrderLine): number {
  const mods = line.modifiers.reduce((sum, m) => sum + m.price, 0);
  return (line.unitPrice + mods) * line.qty;
}

export function orderTotal(order: Order | undefined): number {
  if (!order) return 0;
  return order.lines.reduce((sum, l) => sum + lineTotal(l), 0);
}

export function minutesSince(iso: string | null | undefined): number {
  if (!iso) return 0;
  return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
}

/** Firma de una línea para detectar duplicados (producto + modificadores). */
export function lineSignature(itemId: string, modifiers: ModifierOption[]): string {
  return [itemId, ...modifiers.map((m) => m.id).sort()].join("|");
}

/** Minutos que lleva la línea desde que se envió a cocina (o desde que se creó). */
export function lineWaitMinutes(line: OrderLine): number {
  return minutesSince(line.sentAt ?? line.createdAt);
}

const KITCHEN_RANK: Record<KitchenStatus, number> = {
  pendiente: 0,
  preparando: 1,
  listo: 2,
  entregado: 3,
};

/**
 * Estado real de una línea ya enviada.
 *
 * Las comandas despachadas se borran de `kitchen_tickets` en vivo, así que una
 * línea enviada sin comanda asociada ya fue entregada a la mesa. Antes se
 * asumía que seguía "en cocina" y el garzón recibía avisos de pedidos que ya
 * estaban en la mesa.
 */
export function lineKitchenStatus(
  line: OrderLine,
  orderTickets: KitchenTicket[],
): KitchenStatus | null {
  if (!line.sent) return null;
  const matches = orderTickets.filter((t) =>
    t.lines.some(
      (tl) =>
        tl.name === line.name &&
        (!tl.sentAt || !line.sentAt || tl.sentAt === line.sentAt) &&
        (tl.seat ?? null) === (line.seat ?? null),
    ),
  );
  const best = matches.sort((a, b) => KITCHEN_RANK[a.status] - KITCHEN_RANK[b.status])[0];
  return best ? best.status : "entregado";
}

/** ¿La línea sigue esperando en cocina? (no está lista ni entregada) */
export function lineInKitchen(line: OrderLine, orderTickets: KitchenTicket[]): boolean {
  const status = lineKitchenStatus(line, orderTickets);
  return status === "pendiente" || status === "preparando";
}

/** Tiempo transcurrido desde `iso` en formato h:mm o m min (temporizador de mesa). */
export function elapsedLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const totalMin = minutesSince(iso);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m} min`;
}

/** Color del temporizador según cuánto lleva abierta la mesa. */
export function elapsedTone(iso: string | null | undefined): string {
  const min = minutesSince(iso);
  if (!iso) return "bg-card";
  if (min >= 90) return "bg-coral text-coral-foreground";
  if (min >= 60) return "bg-butter";
  return "bg-lime text-lime-foreground";
}

/** Hora local corta (20:15) para mostrar cuándo se pidió o se envió algo. */
export function clockLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/** "hace 15 min" / "hace 1h 05m" a partir de una marca de tiempo. */
export function agoLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  return `hace ${elapsedLabel(iso)}`;
}

/** Una ronda de pedido: líneas enviadas (o agregadas) en el mismo momento. */
export interface OrderRound<T> {
  key: string;
  /** Momento de referencia de la ronda (envío, o creación si aún no se envía). */
  at: string | null;
  sent: boolean;
  lines: T[];
}

/**
 * Agrupa líneas en rondas: todo lo enviado dentro del mismo minuto cuenta como
 * una misma ronda, de modo que "las papas" y "la bebida pedida 15 min después"
 * quedan separadas y con su propio tiempo.
 */
export function groupRounds<T>(
  lines: T[],
  pick: (line: T) => { sentAt?: string | null | undefined; addedAt?: string | null | undefined },
): OrderRound<T>[] {
  const rounds: OrderRound<T>[] = [];
  const index = new Map<string, OrderRound<T>>();
  for (const line of lines) {
    const { sentAt, addedAt } = pick(line);
    const at = sentAt ?? addedAt ?? null;
    const bucket = at ? new Date(at).toISOString().slice(0, 16) : "sin-hora";
    const key = `${sentAt ? "enviada" : "pendiente"}:${bucket}`;
    let round = index.get(key);
    if (!round) {
      round = { key, at, sent: Boolean(sentAt), lines: [] };
      index.set(key, round);
      rounds.push(round);
    }
    round.lines.push(line);
  }
  return rounds.sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
}

/* ============================================================
 * Métricas de garzones y propinas
 * ========================================================== */

/** Cobro histórico usado para propinas y métricas (hasta 15 días atrás). */
export interface PaymentRecord {
  id: string;
  ticket: string;
  tableCode: string;
  method: Payment["method"];
  amount: number;
  tip: number;
  guests: number;
  serviceMinutes: number | null;
  waiterId: string | null;
  waiterName: string | null;
  cashierId: string | null;
  createdAt: string;
  /** Fecha de anulación: el cobro anulado no cuenta en las métricas. */
  voidedAt?: string | null;
}

export interface WaiterMetrics {
  waiterId: string;
  name: string;
  mesas: number;
  ventas: number;
  propinas: number;
  comensales: number;
  ticketPromedio: number;
  minutosPromedio: number | null;
  minutosMinimo: number | null;
  minutosMaximo: number | null;
  propinaPorcentaje: number;
}

/** Fecha local (YYYY-MM-DD) de un ISO, para agrupar por día de trabajo. */
export function dayKey(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function dayLabel(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y ?? 0, (m ?? 1) - 1, d ?? 1).toLocaleDateString("es-CL", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
}

/** Propinas agrupadas por día para los últimos `days` días (incluye hoy). */
export function tipsByDay(
  records: PaymentRecord[],
  days = 15,
): { key: string; label: string; tips: number; mesas: number }[] {
  const out: { key: string; label: string; tips: number; mesas: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = dayKey(d);
    const rows = records.filter((r) => dayKey(r.createdAt) === key);
    out.push({
      key,
      label: dayLabel(key),
      tips: rows.reduce((s, r) => s + r.tip, 0),
      mesas: rows.length,
    });
  }
  return out;
}

/** Métricas de servicio por garzón sobre un set de cobros. */
export function metricsByWaiter(records: PaymentRecord[], staff: StaffMember[]): WaiterMetrics[] {
  const groups = new Map<string, PaymentRecord[]>();
  for (const r of records) {
    if (!r.waiterId || r.voidedAt) continue;
    groups.set(r.waiterId, [...(groups.get(r.waiterId) ?? []), r]);
  }
  const list: WaiterMetrics[] = [];
  for (const [waiterId, rows] of groups) {
    const times = rows
      .map((r) => r.serviceMinutes)
      .filter((m): m is number => typeof m === "number" && m > 0);
    const ventas = rows.reduce((s, r) => s + r.amount, 0);
    const propinas = rows.reduce((s, r) => s + r.tip, 0);
    list.push({
      waiterId,
      name: staff.find((s) => s.id === waiterId)?.name ?? rows[0]?.waiterName ?? "Garzón",
      mesas: rows.length,
      ventas,
      propinas,
      comensales: rows.reduce((s, r) => s + (r.guests || 0), 0),
      ticketPromedio: rows.length ? Math.round(ventas / rows.length) : 0,
      minutosPromedio: times.length
        ? Math.round(times.reduce((s, t) => s + t, 0) / times.length)
        : null,
      minutosMinimo: times.length ? Math.min(...times) : null,
      minutosMaximo: times.length ? Math.max(...times) : null,
      propinaPorcentaje: ventas > 0 ? Math.round((propinas / ventas) * 1000) / 10 : 0,
    });
  }
  return list.sort((a, b) => b.propinas - a.propinas);
}

/** Saludo cordial según la hora del turno. */
export function greeting(name: string): { hello: string; wish: string } {
  const h = new Date().getHours();
  const momento = h < 12 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches";
  return {
    hello: `${momento}, ${name.split(" ")[0] ?? name} 👋`,
    wish: "Es un gusto tenerte en el equipo. ¡Que tengas un excelente turno!",
  };
}
