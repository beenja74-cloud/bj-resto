import { supabase } from "@/integrations/supabase/client";
import { flushLogs, logMoney } from "@/lib/logs";
import { enqueueOp, isNetworkFailure, isOffline, reportNetwork } from "@/lib/offline-queue";
import { failPos, getPosToken } from "@/lib/pos-session";
import { sucursalSlug } from "@/lib/sucursal";
import { REVIEW_TAG, type Payment } from "@/lib/pos-data";
import { useCash } from "@/store/cash-store";

import { hasElectronicCharge, normalizeCharges } from "../logic";
import { mapPayment, mapPaymentRecord, mapWaiterMetrics, type DbRow } from "../mappers";
import type { PaymentsSlice, PosSlice } from "../types";

const rows = (data: unknown): DbRow[] => (Array.isArray(data) ? (data as DbRow[]) : []);
const firstRow = (data: unknown): DbRow | null =>
  Array.isArray(data) ? ((data[0] as DbRow | undefined) ?? null) : ((data as DbRow | null) ?? null);
let paymentsQueryGeneration = 0;

/** Caja: cobros, anulaciones, historial de propinas y métricas por garzón. */
export const createPaymentsSlice: PosSlice<PaymentsSlice> = (set, get) => ({
  payments: [],
  history: [],
  historyLoading: false,
  staffStats: null,
  staffStatsLoading: false,

  /* ---------------- historial de propinas (sucursal derivada del token) */
  loadHistory: async (days = 15) => {
    const scope = sucursalSlug() ?? "";
    const generation = paymentsQueryGeneration;
    set({ historyLoading: true });
    const res = await supabase.rpc("staff_history", {
      p_days: days,
      p_token: getPosToken(),
    });
    if (res.error) {
      if (generation !== paymentsQueryGeneration || scope !== (sucursalSlug() ?? "")) return;
      set({ historyLoading: false });
      return;
    }
    if (generation !== paymentsQueryGeneration || scope !== (sucursalSlug() ?? "")) return;
    set({ historyLoading: false, history: rows(res.data).map(mapPaymentRecord) });
  },

  /* --------------------------- métricas por garzón (RPC staff_stats) */
  loadStaffStats: async (days = 15) => {
    const scope = sucursalSlug() ?? "";
    const generation = paymentsQueryGeneration;
    set({ staffStatsLoading: true });
    const res = await supabase.rpc("staff_stats", { p_days: days, p_token: getPosToken() });
    if (res.error) {
      // La vista cae al cálculo local (metricsByWaiter sobre history).
      if (generation !== paymentsQueryGeneration || scope !== (sucursalSlug() ?? "")) return;
      set({ staffStatsLoading: false });
      return;
    }
    if (generation !== paymentsQueryGeneration || scope !== (sucursalSlug() ?? "")) return;
    set({ staffStatsLoading: false, staffStats: rows(res.data).map(mapWaiterMetrics) });
  },

  pay: async (tableId, method, amount, extra) => {
    // `amount` es solo el total de preview que muestra la pantalla: el monto
    // real lo recalcula pos_checkout en el servidor desde order_lines.
    const amountPreview = amount;
    const charges = normalizeCharges(method, amount, extra?.breakdown);
    const idempotencyKey =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${tableId}-${Date.now()}`;
    const state = get();
    const table = state.tables.find((t) => t.id === tableId);
    const order = state.orders.find((o) => o.tableId === tableId);

    /**
     * Cobro sin internet: se guarda en la cola con su llave de idempotencia
     * (el reenvío nunca cobra dos veces), la mesa se libera en pantalla y la
     * boleta se puede imprimir igual con el detalle en memoria.
     *
     * Si el cobro incluye tarjeta o transferencia, además queda marcado para
     * revisión manual: el POS de tarjeta depende de su propia señal y hay que
     * confirmar el comprobante en el cierre, no dejarlo a la cola en silencio.
     */
    const electronico = hasElectronicCharge(charges);
    const payOffline = async (): Promise<Payment> => {
      const baseNote = extra?.note ?? null;
      const note = electronico
        ? [baseNote, `${REVIEW_TAG}: cobro electrónico sin conexión, confirmar comprobante`]
            .filter(Boolean)
            .join(" | ")
        : baseNote;
      const sesionAbierta = useCash.getState().sessions.find((s) => s.status === "abierta");
      await enqueueOp({
        kind: "checkout",
        payload: {
          tableId,
          tableCode: table?.code ?? "",
          method,
          discount: Math.round(extra?.discount ?? 0),
          tip: Math.round(extra?.tip ?? 0),
          splits: extra?.splits ?? 1,
          charges,
          received: extra?.received == null ? null : Math.round(extra.received),
          note,
          idempotencyKey,
          amount: Math.round(amountPreview),
          // Blindaje: turno, caja, momento y total impreso quedan congelados,
          // así el reenvío no los toma del turno que esté abierto después.
          token: getPosToken(),
          cashSessionId:
            sesionAbierta && !sesionAbierta.pending && !sesionAbierta.id.startsWith("local-")
              ? sesionAbierta.id
              : null,
          chargedAt: new Date().toISOString(),
          expectedTotal: Math.round(amountPreview),
        },
      });

      const offlinePayment: Payment = {
        id: `offline-${idempotencyKey}`,
        ticket: order?.ticket ?? `OFF-${idempotencyKey.slice(0, 6).toUpperCase()}`,
        tableCode: table?.code ?? "",
        method,
        amount: Math.round(amountPreview),
        time: new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }),
        cashierId: state.actor?.id ?? null,
        cashierName: state.actor?.name ?? null,
        waiterId: order?.waiterId ?? null,
        waiterName: order?.waiterName ?? null,
        tip: Math.round(extra?.tip ?? 0),
        discount: Math.round(extra?.discount ?? 0),
        guests: table?.guests ?? 0,
        splits: extra?.splits ?? 1,
        received: extra?.received == null ? null : Math.round(extra.received),
        change: extra?.change == null ? null : Math.round(extra.change),
        note,
        breakdown: charges,
        items: extra?.items ?? [],
        receiptNumber: null,
        createdAt: new Date().toISOString(),
        pendingSync: true,
        needsReview: electronico,
      };
      set((s) => ({
        payments: [offlinePayment, ...s.payments],
        orders: s.orders.filter((o) => o.tableId !== tableId),
        tables: s.tables.map((t) =>
          t.id === tableId
            ? { ...t, status: "libre", guests: 0, openedMinutes: 0, openedAt: null }
            : t,
        ),
      }));
      logMoney("cobro_offline", {
        mesa: table?.code ?? null,
        metodo: method,
        total: Math.round(amountPreview),
        propina: Math.round(extra?.tip ?? 0),
        cajero: state.actor?.name ?? null,
        revision_manual: electronico,
      });
      return offlinePayment;
    };

    if (isOffline()) return payOffline();

    // Cobro en línea con paciencia corta: si el servidor no contesta en 4 s
    // (wifi conectado pero sin salida), el cobro se guarda igual en el equipo
    // en vez de dejar al cajero mirando la ruedita.
    const corte = new AbortController();
    const alarma = setTimeout(() => corte.abort(), 4000);
    let res;
    try {
      res = await supabase
        .rpc("pos_checkout", {
          p_token: getPosToken(),
          p_table_id: tableId,
          p_method: method,
          p_discount: Math.round(extra?.discount ?? 0),
          p_tip: Math.round(extra?.tip ?? 0),
          p_splits: extra?.splits ?? 1,
          p_charges: charges,
          p_received: extra?.received == null ? null : Math.round(extra.received),
          p_note: extra?.note ?? null,
          p_idempotency_key: idempotencyKey,
        })
        .abortSignal(corte.signal);
    } catch (e) {
      if (!corte.signal.aborted && !isNetworkFailure(e)) throw e;
      reportNetwork(false);
      return payOffline();
    } finally {
      clearTimeout(alarma);
    }
    if (res.error && (corte.signal.aborted || isNetworkFailure(res.error))) {
      reportNetwork(false);
      return payOffline();
    }

    failPos(res.error);
    const row = firstRow(res.data);
    // El detalle de ítems se conserva en memoria para reimprimir la boleta.
    const saved = row ? { ...mapPayment(row), items: extra?.items ?? [] } : null;
    logMoney("cobro", {
      ticket: saved?.ticket ?? null,
      mesa: saved?.tableCode ?? null,
      metodo: method,
      total: saved?.amount ?? null,
      propina: saved?.tip ?? null,
      descuento: Math.round(extra?.discount ?? 0),
      cajero: saved?.cashierName ?? null,
      garzon: saved?.waiterName ?? null,
    });
    void flushLogs();
    await get().load();
    void get().loadHistory();
    void get().loadStaffStats();
    void useCash.getState().load();
    return saved;
  },

  voidPayment: async (paymentId, reason) => {
    const motivo = (reason ?? "").trim();
    if (!motivo) throw new Error("La anulación necesita un motivo");
    const res = await supabase.rpc("pos_void_payment", {
      p_token: getPosToken(),
      p_payment_id: paymentId,
      p_reason: motivo,
    });
    failPos(res.error);
    logMoney("anulacion_pago", { pago: paymentId, motivo });
    void flushLogs();
    await get().load();
    void get().loadHistory();
    void get().loadStaffStats();
    void useCash.getState().load();
  },
});

if (typeof window !== "undefined") {
  window.addEventListener("bjresto:tenant-change", () => {
    paymentsQueryGeneration += 1;
  });
}
