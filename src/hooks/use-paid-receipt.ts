import { toast } from "sonner";

import { METHOD_LABEL, type PayMethod } from "@/lib/billing";
import { formatCLP, type Payment } from "@/lib/pos-data";
import { printReceipt, receiptDateLabel, shareReceipt, type ReceiptData } from "@/lib/receipt";
import { useCaja } from "@/modules/caja/store";

/** Boleta/detalle de un cobro ya registrado. */
export function paidReceipt(p: Payment, kind: "boleta" | "detalle"): ReceiptData {
  return {
    kind,
    ticket: p.ticket,
    tableCode: p.tableCode,
    guests: p.guests ?? null,
    waiterName: p.waiterName ?? null,
    cashierName: p.cashierName ?? null,
    dateLabel: receiptDateLabel(p.createdAt),
    receiptNumber: p.receiptNumber ?? null,
    items: (p.items ?? []).map((i) => ({
      qty: i.qty,
      name: i.name,
      note: i.note ?? null,
      seat: i.seat ?? null,
      total: i.total,
    })),
    totals: {
      subtotal: p.amount - (p.tip ?? 0) + (p.discount ?? 0),
      descuento: p.discount ?? 0,
      propina: p.tip ?? 0,
      total: p.amount,
      porPersona: p.splits && p.splits > 1 ? Math.round(p.amount / p.splits) : null,
      splits: p.splits ?? 1,
    },
    charges: (p.breakdown?.length ? p.breakdown : [{ method: p.method, amount: p.amount }]).map(
      (c) => ({ method: METHOD_LABEL[c.method as PayMethod] ?? c.method, amount: c.amount }),
    ),
    received: p.received ?? null,
    change: p.change ?? null,
    note: p.note ?? null,
  };
}

export interface PaidReceiptActions {
  printPaid: (p: Payment, kind: "boleta" | "detalle") => void;
  /** Envía la boleta por AirDrop, Bluetooth, mensajería o correo. */
  sharePaid: (p: Payment, kind: "boleta" | "detalle") => Promise<void>;
  anular: (p: Payment) => Promise<void>;
}

/** Acciones sobre un cobro registrado: imprimir, enviar y anular. */
export function usePaidReceiptActions(): PaidReceiptActions {
  const voidPayment = useCaja((s) => s.voidPayment);

  return {
    printPaid: (p, kind) => printReceipt(paidReceipt(p, kind)),
    sharePaid: async (p, kind) => {
      const res = await shareReceipt(paidReceipt(p, kind));
      if (res === "compartido") toast.success("Boleta enviada");
      else if (res === "descargado") toast.success("Boleta lista para enviar (archivo descargado)");
    },
    anular: async (p) => {
      const motivo = window.prompt(
        `Anular el cobro ${p.ticket} (${formatCLP(p.amount)}). Motivo:`,
        "",
      );
      if (motivo === null) return;
      if (!motivo.trim()) {
        toast.error("La anulación necesita un motivo");
        return;
      }
      try {
        await voidPayment(p.id, motivo.trim());
        toast.success("Cobro anulado · la mesa vuelve a quedar abierta");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "No se pudo anular el cobro");
      }
    },
  };
}
