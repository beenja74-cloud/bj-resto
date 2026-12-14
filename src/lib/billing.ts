/* ============================================================
 * Cálculo detallado de una cuenta: descuento, propina, división
 * y pago mixto (varios métodos en un mismo cobro).
 * ========================================================== */

export type PayMethod = "efectivo" | "tarjeta" | "transferencia";

export const PAY_METHODS: PayMethod[] = ["efectivo", "tarjeta", "transferencia"];

export const METHOD_LABEL: Record<PayMethod, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

/** Un tramo del pago: cuánto se cobró con cada medio de pago. */
export interface Charge {
  id: string;
  method: PayMethod;
  amount: number;
}

export interface BillTotals {
  subtotal: number;
  descuento: number;
  neto: number;
  propina: number;
  total: number;
  porPersona: number;
}

export interface BillOptions {
  /** Descuento en pesos o en porcentaje del subtotal. */
  discountMode: "monto" | "porcentaje";
  discountValue: number;
  /** Propina en porcentaje del neto o en pesos. */
  tipMode: "porcentaje" | "monto";
  tipValue: number;
  splits: number;
}

export function computeTotals(subtotal: number, o: BillOptions): BillTotals {
  const raw =
    o.discountMode === "porcentaje"
      ? Math.round((subtotal * Math.max(0, o.discountValue)) / 100)
      : Math.round(Math.max(0, o.discountValue));
  const descuento = Math.min(subtotal, raw);
  const neto = subtotal - descuento;
  const propina =
    o.tipMode === "porcentaje"
      ? Math.round((neto * Math.max(0, o.tipValue)) / 100)
      : Math.round(Math.max(0, o.tipValue));
  const total = neto + propina;
  return {
    subtotal,
    descuento,
    neto,
    propina,
    total,
    porPersona: Math.round(total / Math.max(1, Math.floor(o.splits))),
  };
}

export function chargesTotal(charges: Charge[]): number {
  return charges.reduce((s, c) => s + (Number(c.amount) || 0), 0);
}

/** Lo que falta (positivo) o sobra (negativo) por asignar a un medio de pago. */
export function pendingAmount(total: number, charges: Charge[]): number {
  return Math.round(total - chargesTotal(charges));
}

/** Efectivo comprometido en el cobro (para calcular el vuelto). */
export function cashPortion(charges: Charge[]): number {
  return charges.filter((c) => c.method === "efectivo").reduce((s, c) => s + c.amount, 0);
}

/**
 * Vuelto a entregar: lo recibido en efectivo menos el efectivo comprometido.
 *
 * La propina YA está dentro de los tramos de pago (`charges`), así que no se
 * suma otra vez aquí. Sumarla inflaba el vuelto y descuadraba la caja: es el
 * mismo cálculo que hace `pos_checkout` para `change_given`.
 */
export function changeDue(received: number | null | undefined, charges: Charge[]): number {
  if (received === null || received === undefined) return 0;
  return Math.max(0, Math.round(received - cashPortion(charges)));
}

/** Método principal del cobro: el tramo de mayor monto. */
export function dominantMethod(charges: Charge[]): PayMethod {
  const sorted = [...charges].sort((a, b) => b.amount - a.amount);
  return sorted[0]?.method ?? "efectivo";
}

function chargeId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `chg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newCharge(method: PayMethod, amount: number): Charge {
  return { id: `${method}-${chargeId()}`, method, amount };
}

/** Resumen legible del pago mixto: "Tarjeta $12.000 · Efectivo $5.000". */
export function chargesLabel(charges: Charge[], fmt: (n: number) => string): string {
  return charges
    .filter((c) => c.amount > 0)
    .map((c) => `${METHOD_LABEL[c.method]} ${fmt(c.amount)}`)
    .join(" · ");
}
