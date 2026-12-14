/* ============================================================
 * Caja: cortes, cuadres y cambios de turno
 * ========================================================== */

export type PaymentMethod = "efectivo" | "tarjeta" | "transferencia";
export type MovementKind = "ingreso" | "retiro" | "gasto";

export interface CashSession {
  id: string;
  openedAt: string;
  openedBy: string | null;
  openedByName: string | null;
  openingAmount: number;
  closedAt: string | null;
  closedByName: string | null;
  countedCash: number | null;
  countedCard: number | null;
  countedTransfer: number | null;
  notes: string | null;
  status: "abierta" | "cerrada";
  /** Llave local de idempotencia (apertura hecha sin internet). */
  clientKey?: string | null;
  /** true = todavía no confirmada por el servidor (quedó en la cola). */
  pending?: boolean;
}

export interface CashMovement {
  id: string;
  sessionId: string | null;
  kind: MovementKind;
  amount: number;
  reason: string | null;
  staffName: string | null;
  /** Clasificación del gasto (proveedores, sueldos, arriendo…). */
  category?: string | null;
  supplier?: string | null;
  document?: string | null;
  createdAt: string;
  clientKey?: string | null;
  /** true = registrado sin internet, pendiente de confirmar. */
  pending?: boolean;
}

export interface ShiftHandover {
  id: string;
  sessionId: string | null;
  fromStaffName: string | null;
  toStaffName: string | null;
  countedCash: number;
  expectedCash: number;
  difference: number;
  notes: string | null;
  createdAt: string;
}

/** Tramo de un pago mixto: parte del cobro pagada con un medio. */
export interface PaymentLeg {
  method: string;
  amount: number;
}

/** Línea congelada en la boleta: producto, cantidad, precio y costo. */
export interface PaidLine {
  name: string;
  qty: number;
  total: number;
  unitPrice?: number | null;
  /** Costo unitario congelado al cobrar. */
  cost?: number | null;
  /** Comensal (silla) que pidió el producto. */
  seat?: number | null;
  itemId?: string | null;
  note?: string | null;
}

/** Cobro tal como lo necesita el corte de caja. */
export interface CashPayment {
  id: string;
  ticket: string;
  tableCode: string;
  method: PaymentMethod;
  amount: number;
  tip: number;
  guests: number;
  waiterName: string | null;
  cashierName: string | null;
  createdAt: string;
  sessionId: string | null;
  /** Detalle de productos de la boleta (se guarda en la base al cobrar). */
  items?: PaidLine[];
  /** Descuento aplicado al cobro. */
  discount?: number;
  /** Nota del cobro: puede traer la marca de revisión manual (REVISAR-OFFLINE). */
  note?: string | null;
  /** Cobro electrónico tomado sin conexión: confirmar comprobante en el cierre. */
  needsReview?: boolean;
  /** Tramos del pago mixto (tarjeta + efectivo, etc.). */
  breakdown?: PaymentLeg[] | null;
  /** Fecha de anulación: si viene, el cobro sólo cuenta para auditoría. */
  voidedAt?: string | null;
  voidReason?: string | null;
  voidedByName?: string | null;
}

export interface CashSummary {
  ventas: number;
  propinas: number;
  cobros: number;
  comensales: number;
  ticketPromedio: number;
  porMetodo: Record<PaymentMethod, number>;
  ingresos: number;
  retiros: number;
  /** Efectivo que debería haber en el cajón. */
  efectivoEsperado: number;
  esperado: Record<PaymentMethod, number>;
}

export const METHODS: PaymentMethod[] = ["efectivo", "tarjeta", "transferencia"];

export const MOVEMENT_LABEL: Record<MovementKind, string> = {
  ingreso: "Ingreso",
  retiro: "Retiro",
  gasto: "Gasto",
};

/** ¿El cobro fue anulado? Los anulados sólo cuentan para auditoría. */
export function isVoided(p: Pick<CashPayment, "voidedAt">): boolean {
  return Boolean(p.voidedAt);
}

/** Cobros vigentes: los anulados quedan fuera de todo cálculo de caja. */
export function activePayments<T extends { voidedAt?: string | null }>(list: T[]): T[] {
  return list.filter((p) => !p.voidedAt);
}

/** Cobros anulados del listado (auditoría del turno). */
export function voidedPayments<T extends { voidedAt?: string | null }>(list: T[]): T[] {
  return list.filter((p) => Boolean(p.voidedAt));
}

function isMethod(m: string): m is PaymentMethod {
  return m === "efectivo" || m === "tarjeta" || m === "transferencia";
}

/**
 * Reparto real de un cobro entre medios de pago. El pago mixto guarda sus
 * tramos en `breakdown`; lo que falte (o sobre) contra el monto del cobro se
 * atribuye al método principal, así el cuadre nunca pierde ni inventa plata.
 */
export function paymentLegs(p: CashPayment): Record<PaymentMethod, number> {
  const legs: Record<PaymentMethod, number> = { efectivo: 0, tarjeta: 0, transferencia: 0 };
  let repartido = 0;
  for (const leg of p.breakdown ?? []) {
    const monto = Math.round(Number(leg?.amount ?? 0));
    if (!monto || !isMethod(leg.method)) continue;
    legs[leg.method] += monto;
    repartido += monto;
  }
  const resto = Math.round(p.amount) - repartido;
  if (resto !== 0) legs[p.method] += resto;
  return legs;
}

/** Resumen (cuadre teórico) de una sesión de caja. */
export function summarize(
  payments: CashPayment[],
  movements: CashMovement[],
  openingAmount = 0,
): CashSummary {
  const porMetodo: Record<PaymentMethod, number> = {
    efectivo: 0,
    tarjeta: 0,
    transferencia: 0,
  };
  let ventas = 0;
  let propinas = 0;
  let comensales = 0;
  const vigentes = activePayments(payments);
  for (const p of vigentes) {
    const legs = paymentLegs(p);
    for (const m of METHODS) porMetodo[m] += legs[m];
    ventas += p.amount;
    propinas += p.tip;
    comensales += p.guests;
  }
  const ingresos = movements.filter((m) => m.kind === "ingreso").reduce((s, m) => s + m.amount, 0);
  const retiros = movements
    .filter((m) => m.kind === "retiro" || m.kind === "gasto")
    .reduce((s, m) => s + m.amount, 0);

  return {
    ventas,
    propinas,
    cobros: vigentes.length,
    comensales,
    ticketPromedio: vigentes.length ? Math.round(ventas / vigentes.length) : 0,

    porMetodo,
    ingresos,
    retiros,
    efectivoEsperado: openingAmount + porMetodo.efectivo + ingresos - retiros,
    esperado: {
      efectivo: openingAmount + porMetodo.efectivo + ingresos - retiros,
      tarjeta: porMetodo.tarjeta,
      transferencia: porMetodo.transferencia,
    },
  };
}

/** Diferencia entre lo contado y lo esperado (positivo = sobrante). */
export function difference(counted: number, expected: number): number {
  return Math.round(counted - expected);
}

export function differenceLabel(diff: number): string {
  if (diff === 0) return "Caja cuadrada";
  return diff > 0 ? "Sobrante" : "Faltante";
}

export function dateTimeLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function timeLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
}

/* ============================================================
 * Atribución de cobros/movimientos a una sesión de caja
 * ========================================================== */

/** Fin de la ventana de una sesión: su cierre o "ahora" si sigue abierta. */
function sessionWindow(session: CashSession): [number, number] {
  const start = new Date(session.openedAt).getTime();
  const end = session.closedAt ? new Date(session.closedAt).getTime() : Date.now();
  return [start, end];
}

/**
 * Cobros de una sesión. Además de los ligados por `cash_session_id`, incluye
 * los cobros sin sesión asignada que ocurrieron dentro de la ventana de la
 * sesión (por ejemplo cuando la caja se abrió después de empezar a cobrar).
 */
export function paymentsOfSession(payments: CashPayment[], session: CashSession): CashPayment[] {
  const [start, end] = sessionWindow(session);
  return payments.filter((p) => {
    if (p.sessionId) return p.sessionId === session.id;
    const t = new Date(p.createdAt).getTime();
    return t >= start && t <= end;
  });
}

/** Movimientos de la sesión, con la misma tolerancia por ventana horaria. */
export function movementsOfSession(
  movements: CashMovement[],
  session: CashSession,
): CashMovement[] {
  const [start, end] = sessionWindow(session);
  return movements.filter((m) => {
    if (m.sessionId) return m.sessionId === session.id;
    const t = new Date(m.createdAt).getTime();
    return t >= start && t <= end;
  });
}

/** Cobros del día que quedaron fuera de cualquier sesión de caja. */
export function orphanPayments(payments: CashPayment[], sessions: CashSession[]): CashPayment[] {
  return payments.filter((p) => {
    if (p.sessionId) return false;
    const t = new Date(p.createdAt).getTime();
    return !sessions.some((s) => {
      const [start, end] = sessionWindow(s);
      return t >= start && t <= end;
    });
  });
}

/* ============================================================
 * Arqueo por denominaciones (pesos chilenos)
 * ========================================================== */

/** Billetes y monedas en circulación, de mayor a menor. */
export const CLP_DENOMINATIONS = [20000, 10000, 5000, 2000, 1000, 500, 100, 50, 10] as const;

export type DenominationCount = Record<number, number>;

/** Suma del arqueo físico: valor × cantidad de cada denominación. */
export function denominationTotal(counts: DenominationCount): number {
  return CLP_DENOMINATIONS.reduce((sum, d) => sum + d * (counts[d] ?? 0), 0);
}

/** Filas legibles del arqueo (sólo denominaciones con cantidad). */
export function denominationRows(counts: DenominationCount): {
  value: number;
  qty: number;
  total: number;
}[] {
  return CLP_DENOMINATIONS.filter((d) => (counts[d] ?? 0) > 0).map((d) => ({
    value: d,
    qty: counts[d] ?? 0,
    total: d * (counts[d] ?? 0),
  }));
}

/* ============================================================
 * Agregados para reportes
 * ========================================================== */

export interface StaffBreakdown {
  name: string;
  cobros: number;
  ventas: number;
  propinas: number;
  comensales: number;
  ticketPromedio: number;
}

/** Ventas y propinas por garzón dentro del turno. */
export function byWaiter(payments: CashPayment[]): StaffBreakdown[] {
  const map = new Map<string, StaffBreakdown>();
  for (const p of activePayments(payments)) {
    const name = p.waiterName ?? "Sin garzón";
    const row = map.get(name) ?? {
      name,
      cobros: 0,
      ventas: 0,
      propinas: 0,
      comensales: 0,
      ticketPromedio: 0,
    };
    row.cobros += 1;
    row.ventas += p.amount;
    row.propinas += p.tip;
    row.comensales += p.guests;
    map.set(name, row);
  }
  return [...map.values()]
    .map((r) => ({ ...r, ticketPromedio: r.cobros ? Math.round(r.ventas / r.cobros) : 0 }))
    .sort((a, b) => b.ventas - a.ventas);
}

/** Retiros y gastos agrupados por categoría (o motivo si no tiene categoría). */
export function byExpenseCategory(
  movements: CashMovement[],
): { category: string; total: number; count: number }[] {
  const map = new Map<string, { category: string; total: number; count: number }>();
  for (const m of movements) {
    if (m.kind === "ingreso") continue;
    const category = m.category?.trim() || m.reason?.trim() || "Sin clasificar";
    const row = map.get(category) ?? { category, total: 0, count: 0 };
    row.total += m.amount;
    row.count += 1;
    map.set(category, row);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/** Ventas por hora del turno, útil para ver los peaks del servicio. */
export function byHour(
  payments: CashPayment[],
): { hour: string; ventas: number; cobros: number }[] {
  const map = new Map<string, { hour: string; ventas: number; cobros: number }>();
  for (const p of activePayments(payments)) {
    const d = new Date(p.createdAt);
    const hour = `${String(d.getHours()).padStart(2, "0")}:00`;
    const row = map.get(hour) ?? { hour, ventas: 0, cobros: 0 };
    row.ventas += p.amount;
    row.cobros += 1;
    map.set(hour, row);
  }
  return [...map.values()].sort((a, b) => a.hour.localeCompare(b.hour));
}
