/* ============================================================
 * Cálculo puro del cierre de caja: montos contados, diferencia
 * total contra lo esperado y notas del arqueo. Sin React ni base.
 * ========================================================== */

import {
  denominationRows,
  denominationTotal,
  difference,
  type CashPayment,
  type CashSession,
  type DenominationCount,
  type PaymentMethod,
} from "@/lib/cash";
import { formatCLP } from "@/lib/pos-data";

export type CountedAmounts = Record<PaymentMethod, number>;

/**
 * Montos contados del turno abierto. El arqueo por denominaciones manda
 * sobre el efectivo tecleado cuando tiene al menos una unidad.
 */
export function countedAmounts(input: {
  denoms: DenominationCount;
  cash: string;
  card: string;
  transfer: string;
}): CountedAmounts {
  const denomTotal = denominationTotal(input.denoms);
  return {
    efectivo: denomTotal > 0 ? denomTotal : Number(input.cash || 0),
    tarjeta: Number(input.card || 0),
    transferencia: Number(input.transfer || 0),
  };
}

/** Montos ya guardados de un turno cerrado. */
export function closedAmounts(active: CashSession | null): CountedAmounts {
  return {
    efectivo: active?.countedCash ?? 0,
    tarjeta: active?.countedCard ?? 0,
    transferencia: active?.countedTransfer ?? 0,
  };
}

/** Suma de las diferencias (contado − esperado) de los tres métodos. */
export function differenceTotal(
  shown: CountedAmounts,
  esperado: Record<PaymentMethod, number>,
): number {
  return (
    difference(shown.efectivo, esperado.efectivo) +
    difference(shown.tarjeta, esperado.tarjeta) +
    difference(shown.transferencia, esperado.transferencia)
  );
}

/**
 * Notas del cierre: comentario del cajero + detalle del arqueo + aviso de
 * cobros electrónicos que quedaron por revisar.
 */
export function buildClosingNotes(input: {
  notes: string;
  denoms: DenominationCount;
  porRevisar: CashPayment[];
}): string {
  const detalle = denominationRows(input.denoms)
    .map((r) => `${r.qty}×${formatCLP(r.value)}`)
    .join(" · ");
  const revision =
    input.porRevisar.length > 0
      ? `Revisión manual: ${input.porRevisar.length} cobro(s) electrónico(s) sin conexión (${input.porRevisar
          .map((p) => `mesa ${p.tableCode} ${formatCLP(p.amount)}`)
          .join(", ")})`
      : "";
  return [input.notes.trim(), detalle ? `Arqueo: ${detalle}` : "", revision]
    .filter(Boolean)
    .join(" | ");
}
