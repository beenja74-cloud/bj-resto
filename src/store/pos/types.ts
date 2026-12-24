import type { StateCreator } from "zustand";

import type {
  InventoryItem,
  InventoryMovement,
  KitchenStatus,
  KitchenTicket,
  MenuCategory,
  MenuItem,
  ModifierOption,
  Order,
  Payment,
  PaymentRecord,
  Priority,
  Recipe,
  RestaurantTable,
  Section,
  StaffMember,
  Station,
  WaiterMetrics,
} from "@/lib/pos-data";
import type { OperationalNotice } from "@/lib/operational-notices";

/** Detalle fino de un cobro: propina, descuento, vuelto y pago mixto. */
export interface PayDetail {
  tip?: number;
  tipPercent?: number | null;
  splits?: number;
  discount?: number;
  received?: number | null;
  change?: number | null;
  note?: string | null;
  breakdown?: { method: string; amount: number }[];
  items?: {
    qty: number;
    name: string;
    note?: string | null;
    seat?: number | null;
    total: number;
  }[];
}

/** Empleado con el turno abierto (garzón/cajero/admin). */
export interface PosActor {
  id: string;
  name: string;
  kind: "admin" | "staff";
}

/* ------------------------------------------------------------ dominios */

/** Estado compartido: carga inicial, realtime y personal del turno. */
export interface SyncSlice {
  /** Sucursal dueña de la foto cargada en este store. */
  tenantScope: string;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  /** Última sincronización recibida desde la base (indicador "en vivo"). */
  syncedAt: number;
  staff: StaffMember[];
  operationalNotices: OperationalNotice[];
  actor: PosActor | null;
  setActor: (actor: PosActor | null) => void;
  load: () => Promise<void>;
  /** Sincronía en vivo garzón ↔ cocina ↔ caja (realtime). Devuelve limpieza. */
  subscribeLive: () => () => void;
}

/** Salón: sectores, mesas y reparto de garzones. */
export interface TablesSlice {
  sections: Section[];
  tables: RestaurantTable[];
  createSection: (name: string) => Promise<void>;
  /** Crea el sector y, de una vez, sus mesas numeradas. */
  createSectionWithTables: (input: {
    name: string;
    tables: number;
    seats: number;
    prefix?: string;
  }) => Promise<void>;
  setGuests: (tableId: string, guests: number) => Promise<void>;
  deleteSection: (id: string) => Promise<void>;
  createTable: (input: { code: string; sectionId: string; seats: number }) => Promise<void>;
  updateTable: (
    id: string,
    patch: Partial<{ code: string; sectionId: string; seats: number; color: string | null }>,
  ) => Promise<void>;
  deleteTable: (id: string) => Promise<void>;
  openTable: (tableId: string, guests: number) => Promise<void>;
  markToPay: (tableId: string) => Promise<void>;
  /** Cierra una mesa huérfana sin cobrar: anula el pedido y la deja libre. */
  freeTable: (tableId: string, reason: string) => Promise<void>;
  assignTable: (tableId: string, waiterId: string | null) => Promise<void>;
  autoBalance: () => Promise<number>;
}

/** Carta: categorías y productos. */
export interface MenuSlice {
  categories: MenuCategory[];
  menu: MenuItem[];
  createCategory: (name: string) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  createMenuItem: (input: {
    name: string;
    categoryId: string;
    price: number;
    station: Station;
    modifiers?: ModifierOption[];
  }) => Promise<void>;
  updateMenuItem: (id: string, patch: Partial<MenuItem>) => Promise<void>;
  deleteMenuItem: (id: string) => Promise<void>;
  toggleAvailability: (itemId: string) => Promise<void>;
  updateMenuPrice: (itemId: string, price: number) => Promise<void>;
}

/** Pedido de la mesa: líneas que aún no llegan a cocina. */
export interface OrdersSlice {
  orders: Order[];
  addLine: (
    tableId: string,
    item: MenuItem,
    modifiers: ModifierOption[],
    seat?: number | null,
  ) => Promise<void>;
  updateNote: (tableId: string, note: string) => Promise<void>;
  changeQty: (tableId: string, lineId: string, delta: number) => Promise<void>;
  removeLine: (tableId: string, lineId: string, reason: string) => Promise<void>;
  updateLine: (
    tableId: string,
    lineId: string,
    patch: {
      qty?: number;
      modifiers?: ModifierOption[];
      seat?: number | null;
      note?: string | null;
    },
  ) => Promise<void>;
  setLinePriority: (tableId: string, lineId: string, priority: Priority) => Promise<void>;
}

/** Cocina: comandas enviadas, estados y alertas. */
export interface KitchenSlice {
  tickets: KitchenTicket[];
  sendToKitchen: (tableId: string) => Promise<number>;
  setTicketStatus: (ticketId: string, status: KitchenStatus) => Promise<void>;
  /** Entrega (o deshace) un plato suelto de la comanda. */
  setTicketLineDelivered: (
    ticketId: string,
    lineIndex: number,
    delivered: boolean,
  ) => Promise<void>;
  setTicketPriority: (ticketId: string, priority: Priority, note?: string | null) => Promise<void>;
}

/** Caja: cobros, anulaciones, historial y métricas por garzón. */
export interface PaymentsSlice {
  payments: Payment[];
  /** Cobros de los últimos 15 días (propinas + métricas por garzón). */
  history: PaymentRecord[];
  historyLoading: boolean;
  loadHistory: (days?: number) => Promise<void>;
  /**
   * Métricas por garzón calculadas en el servidor (RPC `staff_stats`).
   * `null` = aún no se ha podido consultar; la vista cae al cálculo local.
   */
  staffStats: WaiterMetrics[] | null;
  staffStatsLoading: boolean;
  loadStaffStats: (days?: number) => Promise<void>;
  pay: (
    tableId: string,
    method: Payment["method"],
    amount: number,
    extra?: PayDetail,
  ) => Promise<Payment | null>;
  /** Anula un cobro ya registrado (queda auditado y reabre la mesa). */
  voidPayment: (paymentId: string, reason: string) => Promise<void>;
}

/** Inventario: insumos, bitácora de stock y recetas. */
export interface InventorySlice {
  inventory: InventoryItem[];
  /** Bitácora de stock (últimos movimientos) para justificar el inventario. */
  movements: InventoryMovement[];
  /** Recetas: insumos que descuenta cada producto al entregarse. */
  recipes: Recipe[];
  createInventoryItem: (input: Omit<InventoryItem, "id">) => Promise<void>;
  updateInventoryItem: (id: string, patch: Partial<Omit<InventoryItem, "id">>) => Promise<void>;
  deleteInventoryItem: (id: string) => Promise<void>;
  adjustStock: (itemId: string, delta: number) => Promise<void>;
  setRecipe: (itemId: string, inventoryItemId: string, qty: number) => Promise<void>;
  removeRecipe: (id: string) => Promise<void>;
}

/**
 * Estado completo del POS: la unión de los dominios. Cada slice vive en su
 * propio archivo (`src/store/pos/slices/*`) y sólo se comunica con los demás
 * a través de este contrato.
 */
export type PosState = SyncSlice &
  TablesSlice &
  MenuSlice &
  OrdersSlice &
  KitchenSlice &
  PaymentsSlice &
  InventorySlice;

/** Firma común de los creadores de slice. */
export type PosSlice<T> = StateCreator<PosState, [], [], T>;

/** `set`/`get` acotados que usan los helpers compartidos entre dominios. */
export type PosSet = (partial: Partial<PosState>) => void;
export type PosGet = () => PosState;
