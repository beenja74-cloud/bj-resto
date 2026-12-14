/* ============================================================
 * Motor de métricas financieras.
 *
 * Todo se calcula con datos reales de `payments` (cobros con su
 * detalle de items) y `cash_movements` (gastos/retiros/ingresos),
 * más los costos por producto y los parámetros del local.
 * ========================================================== */

import { METHODS, activePayments, paymentLegs } from "@/lib/cash";
import type { CashMovement, CashPayment, PaymentMethod } from "@/lib/cash";
import { dayKey } from "@/lib/pos-data";

export interface FinanceSettings {
  businessName: string;
  taxId: string | null;
  address: string | null;
  vatRate: number;
  cardFee: number;
  transferFee: number;
  tipShare: number;
  dailyGoal: number;
  monthlyGoal: number;
  fixedMonthlyCost: number;
  defaultFloat: number;
  receiptFooter: string;
}

export const DEFAULT_FINANCE_SETTINGS: FinanceSettings = {
  businessName: "BJresto",
  taxId: null,
  address: null,
  vatRate: 19,
  cardFee: 1.49,
  transferFee: 0,
  tipShare: 100,
  dailyGoal: 0,
  monthlyGoal: 0,
  fixedMonthlyCost: 0,
  defaultFloat: 0,
  receiptFooter: "¡Gracias por tu visita!",
};

/** Ítem tal como queda congelado en el cobro (payments.items). */
export interface PaidItem {
  qty: number;
  name: string;
  total: number;
  unitPrice?: number | null;
  /** Costo congelado al momento de cobrar (parche 56). */
  cost?: number | null;
  seat?: number | null;
  itemId?: string | null;
  note?: string | null;
}

export type RangeKey = "hoy" | "ayer" | "7d" | "30d" | "mes" | "mes_pasado" | "custom";

export const RANGE_LABEL: Record<RangeKey, string> = {
  hoy: "Hoy",
  ayer: "Ayer",
  "7d": "7 días",
  "30d": "30 días",
  mes: "Mes actual",
  mes_pasado: "Mes pasado",
  custom: "Personalizado",
};

export interface Period {
  from: Date;
  to: Date;
  days: number;
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

export function periodOf(range: RangeKey, custom?: { from: string; to: string }): Period {
  const now = new Date();
  let from = startOfDay(now);
  let to = endOfDay(now);

  if (range === "ayer") {
    from = startOfDay(new Date(now.getTime() - 86400000));
    to = endOfDay(from);
  } else if (range === "7d") {
    from = startOfDay(new Date(now.getTime() - 6 * 86400000));
  } else if (range === "30d") {
    from = startOfDay(new Date(now.getTime() - 29 * 86400000));
  } else if (range === "mes") {
    from = startOfDay(new Date(now.getFullYear(), now.getMonth(), 1));
  } else if (range === "mes_pasado") {
    from = startOfDay(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    to = endOfDay(new Date(now.getFullYear(), now.getMonth(), 0));
  } else if (range === "custom" && custom?.from && custom?.to) {
    from = startOfDay(new Date(`${custom.from}T00:00:00`));
    to = endOfDay(new Date(`${custom.to}T00:00:00`));
  }

  const days = Math.max(1, Math.round((endOfDay(to).getTime() - from.getTime()) / 86400000));
  return { from, to, days };
}

/** Mismo largo de periodo, inmediatamente anterior (para comparar). */
export function previousPeriod(p: Period): Period {
  const span = p.to.getTime() - p.from.getTime();
  const to = new Date(p.from.getTime() - 1);
  const from = new Date(to.getTime() - span);
  return { from, to, days: p.days };
}

export function inPeriod(iso: string | null | undefined, p: Period): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= p.from.getTime() && t <= p.to.getTime();
}

/* ------------------------------------------------------------- costos */

/** Mapa nombre de producto (normalizado) → costo unitario. */
export type CostMap = Record<string, number>;

export function costKey(name: string): string {
  return name.trim().toLowerCase();
}

export function itemsOf(p: CashPayment & { items?: PaidItem[] }): PaidItem[] {
  return Array.isArray(p.items) ? p.items : [];
}

/**
 * Costo unitario de un ítem cobrado. Se prefiere el costo congelado en la
 * boleta (así el histórico no cambia si mañana suben los costos) y, si esa
 * boleta es anterior al parche 56, se usa el costo actual de la carta.
 */
export function unitCostOf(item: PaidItem, costs: CostMap): number {
  const frozen = Number(item.cost ?? 0);
  if (frozen > 0) return frozen;
  return costs[costKey(item.name)] ?? 0;
}

export function cogsOf(payment: CashPayment & { items?: PaidItem[] }, costs: CostMap): number {
  return itemsOf(payment).reduce((sum, i) => sum + unitCostOf(i, costs) * (Number(i.qty) || 0), 0);
}

/* ------------------------------------------------------------- KPIs */

export interface FinanceKpis {
  cobros: number;
  /** Total cobrado incluyendo propina. */
  cobrado: number;
  /** Venta del local (sin propina). */
  ventas: number;
  propinas: number;
  descuentos: number;
  comensales: number;
  ticketPromedio: number;
  ventaPorComensal: number;
  /** Venta neta sin IVA + IVA débito. */
  neto: number;
  iva: number;
  /** Costo de mercadería vendida (según receta/costo por producto). */
  cogs: number;
  margenBruto: number;
  margenPct: number;
  comisiones: number;
  gastos: number;
  retiros: number;
  ingresos: number;
  costosFijos: number;
  utilidad: number;
  utilidadPct: number;
  porMetodo: Record<PaymentMethod, number>;
  /** Cobertura de propinas del equipo según el % configurado. */
  propinaEquipo: number;
}

const ZERO_METHODS: Record<PaymentMethod, number> = {
  efectivo: 0,
  tarjeta: 0,
  transferencia: 0,
};

export function computeKpis(
  payments: (CashPayment & { items?: PaidItem[]; discount?: number })[],
  movements: CashMovement[],
  settings: FinanceSettings,
  costs: CostMap,
  period: Period,
): FinanceKpis {
  const porMetodo = { ...ZERO_METHODS };
  let cobrado = 0;
  let propinas = 0;
  let descuentos = 0;
  let comensales = 0;
  let cogs = 0;

  const vigentes = activePayments(payments);
  for (const p of vigentes) {
    // Pago mixto: cada tramo suma a su propio medio (el resto al principal).
    const legs = paymentLegs(p);
    for (const m of METHODS) porMetodo[m] += legs[m];
    cobrado += p.amount;
    propinas += p.tip;
    descuentos += Number(p.discount ?? 0);
    comensales += p.guests;
    cogs += cogsOf(p, costs);
  }

  const ventas = Math.max(0, cobrado - propinas);
  const neto = Math.round(ventas / (1 + settings.vatRate / 100));
  const iva = ventas - neto;
  const comisiones = Math.round(
    (porMetodo.tarjeta * settings.cardFee) / 100 +
      (porMetodo.transferencia * settings.transferFee) / 100,
  );
  const gastos = movements.filter((m) => m.kind === "gasto").reduce((s, m) => s + m.amount, 0);
  const retiros = movements.filter((m) => m.kind === "retiro").reduce((s, m) => s + m.amount, 0);
  const ingresos = movements.filter((m) => m.kind === "ingreso").reduce((s, m) => s + m.amount, 0);
  const costosFijos = Math.round((settings.fixedMonthlyCost / 30) * period.days);
  const margenBruto = neto - cogs;
  const utilidad = margenBruto - comisiones - gastos - costosFijos;

  return {
    cobros: vigentes.length,
    cobrado,
    ventas,
    propinas,
    descuentos,
    comensales,
    ticketPromedio: vigentes.length ? Math.round(ventas / vigentes.length) : 0,
    ventaPorComensal: comensales ? Math.round(ventas / comensales) : 0,
    neto,
    iva,
    cogs: Math.round(cogs),
    margenBruto: Math.round(margenBruto),
    margenPct: neto ? (margenBruto / neto) * 100 : 0,
    comisiones,
    gastos,
    retiros,
    ingresos,
    costosFijos,
    utilidad: Math.round(utilidad),
    utilidadPct: neto ? (utilidad / neto) * 100 : 0,
    porMetodo,
    propinaEquipo: Math.round((propinas * settings.tipShare) / 100),
  };
}

/* ----------------------------------------------------------- series */

export interface DayRow {
  key: string;
  label: string;
  ventas: number;
  propinas: number;
  cobros: number;
  comensales: number;
  cogs: number;
  margen: number;
}

export function byDay(
  payments: (CashPayment & { items?: PaidItem[] })[],
  costs: CostMap,
  period: Period,
): DayRow[] {
  const map = new Map<string, DayRow>();
  for (let d = new Date(period.from); d <= period.to; d = new Date(d.getTime() + 86400000)) {
    // Clave en horario local (Santiago): con `toISOString` un cobro de la
    // noche cae en el día siguiente y el corte diario no cuadra.
    const key = dayKey(d);
    map.set(key, {
      key,
      label: d.toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit" }),
      ventas: 0,
      propinas: 0,
      cobros: 0,
      comensales: 0,
      cogs: 0,
      margen: 0,
    });
  }
  for (const p of activePayments(payments)) {
    const key = dayKey(p.createdAt);
    const row = map.get(key);
    if (!row) continue;
    row.ventas += p.amount - p.tip;
    row.propinas += p.tip;
    row.cobros += 1;
    row.comensales += p.guests;
    row.cogs += cogsOf(p, costs);
  }
  return [...map.values()].map((r) => ({ ...r, margen: Math.round(r.ventas - r.cogs) }));
}

export interface HourRow {
  hora: string;
  ventas: number;
  cobros: number;
}

export function byHour(payments: CashPayment[]): HourRow[] {
  const slots: HourRow[] = Array.from({ length: 24 }, (_, h) => ({
    hora: `${String(h).padStart(2, "0")}h`,
    ventas: 0,
    cobros: 0,
  }));
  for (const p of activePayments(payments)) {
    const slot = slots[new Date(p.createdAt).getHours()]!;
    slot.ventas += p.amount - p.tip;
    slot.cobros += 1;
  }
  const first = slots.findIndex((s) => s.cobros > 0);
  if (first === -1) return slots.slice(11, 24);
  const last = slots.map((s) => s.cobros > 0).lastIndexOf(true);
  return slots.slice(Math.max(0, first - 1), Math.min(24, last + 2));
}

const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export function byWeekday(payments: CashPayment[]): { dia: string; ventas: number }[] {
  const acc = WEEKDAYS.map((dia) => ({ dia, ventas: 0 }));
  for (const p of activePayments(payments))
    acc[new Date(p.createdAt).getDay()]!.ventas += p.amount - p.tip;
  return [...acc.slice(1), acc[0]!];
}

export interface ProductRow {
  name: string;
  unidades: number;
  venta: number;
  costo: number;
  margen: number;
  margenPct: number;
  participacion: number;
  /** Precio de venta unitario promedio del periodo. */
  precioUnit: number;
  /** Costo unitario promedio usado en el periodo. */
  costoUnit: number;
  /** Ítems sin costo cargado: el margen de esas unidades queda inflado. */
  sinCosto: number;
}

export function byProduct(
  payments: (CashPayment & { items?: PaidItem[] })[],
  costs: CostMap,
): ProductRow[] {
  const map = new Map<string, ProductRow>();
  let totalVenta = 0;
  for (const p of activePayments(payments)) {
    for (const i of itemsOf(p)) {
      const qty = Number(i.qty) || 0;
      const venta = Number(i.total) || 0;
      const unit = unitCostOf(i, costs);
      const cur = map.get(i.name) ?? {
        name: i.name,
        unidades: 0,
        venta: 0,
        costo: 0,
        margen: 0,
        margenPct: 0,
        participacion: 0,
        precioUnit: 0,
        costoUnit: 0,
        sinCosto: 0,
      };
      cur.unidades += qty;
      cur.venta += venta;
      cur.costo += unit * qty;
      if (unit <= 0) cur.sinCosto += qty;
      totalVenta += venta;
      map.set(i.name, cur);
    }
  }
  return [...map.values()]
    .map((r) => ({
      ...r,
      costo: Math.round(r.costo),
      margen: Math.round(r.venta - r.costo),
      margenPct: r.venta ? ((r.venta - r.costo) / r.venta) * 100 : 0,
      participacion: totalVenta ? (r.venta / totalVenta) * 100 : 0,
      precioUnit: r.unidades ? Math.round(r.venta / r.unidades) : 0,
      costoUnit: r.unidades ? Math.round(r.costo / r.unidades) : 0,
    }))
    .sort((a, b) => b.venta - a.venta);
}

/* -------------------------------------------------- márgenes por foco */

/** Fila de margen para cualquier agrupación (mesa, garzón, producto). */
export interface MarginRow {
  key: string;
  label: string;
  cobros: number;
  unidades: number;
  venta: number;
  costo: number;
  margen: number;
  margenPct: number;
  /** Detalle: qué productos explican ese margen (los 5 mayores). */
  top: { name: string; venta: number; margen: number }[];
}

function marginBase(
  key: string,
  label: string,
): MarginRow & {
  detalle: Map<string, { venta: number; margen: number }>;
} {
  return {
    key,
    label,
    cobros: 0,
    unidades: 0,
    venta: 0,
    costo: 0,
    margen: 0,
    margenPct: 0,
    top: [],
    detalle: new Map(),
  };
}

/**
 * Compara costo contra precio de venta agrupando por lo que se elija:
 * mesa (`table`) o garzón (`waiter`). Usa el detalle congelado en la boleta,
 * así que también sirve para días anteriores.
 */
export function byMargin(
  payments: (CashPayment & { items?: PaidItem[] })[],
  costs: CostMap,
  group: "table" | "waiter",
): MarginRow[] {
  const map = new Map<string, ReturnType<typeof marginBase>>();
  for (const p of activePayments(payments)) {
    const label = group === "table" ? p.tableCode || "Sin mesa" : (p.waiterName ?? "Sin asignar");
    const cur = map.get(label) ?? marginBase(label, label);
    cur.cobros += 1;
    for (const i of itemsOf(p)) {
      const qty = Number(i.qty) || 0;
      const venta = Number(i.total) || 0;
      const costo = unitCostOf(i, costs) * qty;
      cur.unidades += qty;
      cur.venta += venta;
      cur.costo += costo;
      const d = cur.detalle.get(i.name) ?? { venta: 0, margen: 0 };
      d.venta += venta;
      d.margen += venta - costo;
      cur.detalle.set(i.name, d);
    }
    map.set(label, cur);
  }
  return [...map.values()]
    .map(({ detalle, ...r }) => ({
      ...r,
      costo: Math.round(r.costo),
      margen: Math.round(r.venta - r.costo),
      margenPct: r.venta ? ((r.venta - r.costo) / r.venta) * 100 : 0,
      top: [...detalle.entries()]
        .map(([name, d]) => ({ name, venta: d.venta, margen: Math.round(d.margen) }))
        .sort((a, b) => b.venta - a.venta)
        .slice(0, 5),
    }))
    .sort((a, b) => b.venta - a.venta);
}

export interface StaffRow {
  name: string;
  ventas: number;
  cobros: number;
  propinas: number;
  comensales: number;
  ticket: number;
  propinaPct: number;
}

export function byWaiter(payments: CashPayment[]): StaffRow[] {
  const map = new Map<string, StaffRow>();
  for (const p of activePayments(payments)) {
    const key = p.waiterName ?? "Sin asignar";
    const cur = map.get(key) ?? {
      name: key,
      ventas: 0,
      cobros: 0,
      propinas: 0,
      comensales: 0,
      ticket: 0,
      propinaPct: 0,
    };
    cur.ventas += p.amount - p.tip;
    cur.propinas += p.tip;
    cur.cobros += 1;
    cur.comensales += p.guests;
    map.set(key, cur);
  }
  return [...map.values()]
    .map((r) => ({
      ...r,
      ticket: r.cobros ? Math.round(r.ventas / r.cobros) : 0,
      propinaPct: r.ventas ? (r.propinas / r.ventas) * 100 : 0,
    }))
    .sort((a, b) => b.ventas - a.ventas);
}

export interface ExpenseRow {
  category: string;
  total: number;
  movimientos: number;
  pct: number;
}

export function byExpenseCategory(movements: CashMovement[]): ExpenseRow[] {
  const gastos = movements.filter((m) => m.kind === "gasto" || m.kind === "retiro");
  const total = gastos.reduce((s, m) => s + m.amount, 0);
  const map = new Map<string, ExpenseRow>();
  for (const m of gastos) {
    const key =
      (m as CashMovement & { category?: string | null }).category ||
      (m.kind === "retiro" ? "Retiros" : "Sin categoría");
    const cur = map.get(key) ?? { category: key, total: 0, movimientos: 0, pct: 0 };
    cur.total += m.amount;
    cur.movimientos += 1;
    map.set(key, cur);
  }
  return [...map.values()]
    .map((r) => ({ ...r, pct: total ? (r.total / total) * 100 : 0 }))
    .sort((a, b) => b.total - a.total);
}

export const EXPENSE_CATEGORIES = [
  "Proveedores",
  "Sueldos",
  "Arriendo",
  "Servicios básicos",
  "Mantención",
  "Marketing",
  "Impuestos",
  "Otros",
];

/** Variación porcentual contra el periodo anterior. */
export function delta(current: number, previous: number): number | null {
  if (!previous) return current ? 100 : null;
  return ((current - previous) / previous) * 100;
}

export function deltaLabel(value: number | null): string {
  if (value === null) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

/** Proyección lineal del mes en curso según el ritmo diario real. */
export function monthProjection(payments: CashPayment[]): {
  acumulado: number;
  proyectado: number;
  diasTranscurridos: number;
  diasMes: number;
  promedioDiario: number;
} {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const diasMes = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const diasTranscurridos = now.getDate();
  const acumulado = activePayments(payments)
    .filter((p) => new Date(p.createdAt) >= first)
    .reduce((s, p) => s + p.amount - p.tip, 0);
  const promedioDiario = Math.round(acumulado / Math.max(1, diasTranscurridos));
  return {
    acumulado,
    proyectado: promedioDiario * diasMes,
    diasTranscurridos,
    diasMes,
    promedioDiario,
  };
}

export function pct(value: number): string {
  return `${value.toFixed(1)}%`;
}
