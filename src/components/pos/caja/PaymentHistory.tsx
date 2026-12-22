import { useMemo, useState } from "react";

import { Field, inputCls } from "@/components/pos/Field";
import { usePaidReceiptActions } from "@/hooks/use-paid-receipt";
import { METHOD_LABEL, chargesLabel, type PayMethod } from "@/lib/billing";
import { dateTimeLabel, paymentsOfSession, timeLabel } from "@/lib/cash";
import { dayKey, formatCLP } from "@/lib/pos-data";
import { openSessionOf, useCash } from "@/store/cash-store";
import { useCaja } from "@/modules/caja/store";

interface Props {
  /** Garzón con «cobrar mis mesas»: sólo sus cobros y siempre por día. */
  mine: boolean;
  sessionName: string | undefined;
}

/** Historial de cobros filtrable por turno (sesión de caja) o por día. */
export function PaymentHistory({ mine, sessionName }: Props) {
  const cash = useCash();
  const payments = useCaja((s) => s.payments);
  const { printPaid, sharePaid, anular } = usePaidReceiptActions();

  const [histScopeRaw, setHistScope] = useState<"turno" | "dia">("turno");
  const histScope = mine ? "dia" : histScopeRaw;
  const [histSessionId, setHistSessionId] = useState("");
  const [histDay, setHistDay] = useState(dayKey(new Date()));

  const openSession = cash.sessions.find((s) => s.status === "abierta") ?? null;
  const histSession =
    cash.sessions.find((s) => s.id === histSessionId) ?? openSession ?? cash.sessions[0] ?? null;
  const dayOptions = useMemo(() => {
    const set = new Set<string>([dayKey(new Date())]);
    for (const p of cash.payments) set.add(dayKey(p.createdAt));
    return [...set].sort().reverse();
  }, [cash.payments]);

  const posPaymentsById = useMemo(() => new Map(payments.map((p) => [p.id, p])), [payments]);

  // Filas del historial: se parte de los cobros del corte (30 días) y se
  // enriquece con el detalle completo cuando sigue en memoria (reimpresión).
  const historyRows = useMemo(() => {
    let list = cash.payments;
    if (histScope === "turno" && histSession) {
      list = paymentsOfSession(list, histSession);
    } else if (histScope === "dia") {
      list = list.filter((p) => dayKey(p.createdAt) === histDay);
    }
    if (mine) {
      list = list.filter((p) => p.cashierName === sessionName || p.waiterName === sessionName);
    }
    return list.map((cp) => ({ cash: cp, payment: posPaymentsById.get(cp.id) ?? null }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cash.payments, histScope, histSession?.id, histDay, mine, sessionName, posPaymentsById]);

  const historyTotal = historyRows.reduce((s, r) => s + r.cash.amount, 0);
  const historyTips = historyRows.reduce((s, r) => s + r.cash.tip, 0);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-balance font-display text-lg font-semibold sm:text-2xl">
          {mine ? "Mis cobros" : "Historial de pagos"}
        </h2>
        <span className="rounded-lg border-2 border-ink bg-lime/30 px-3 py-1.5 text-sm font-semibold">
          {formatCLP(historyTotal)}
        </span>
      </div>

      {/* Filtros: por turno (sesión de caja) o por día */}
      <div className="pop mb-4 flex flex-wrap items-end gap-2 rounded-2xl border-2 border-ink bg-card p-3">
        {!mine && (
          <div className="flex overflow-hidden rounded-lg border-2 border-ink">
            {(
              [
                { key: "turno", label: "Por turno" },
                { key: "dia", label: "Por día" },
              ] as const
            ).map((o) => (
              <button
                key={o.key}
                onClick={() => setHistScope(o.key)}
                className={`px-3 py-1.5 text-xs font-semibold ${
                  histScope === o.key ? "bg-ink text-canvas" : "bg-canvas"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        )}
        {histScope === "turno" ? (
          <Field label="Turno (sesión de caja)">
            <select
              value={histSession?.id ?? ""}
              onChange={(e) => setHistSessionId(e.target.value)}
              className={`${inputCls} w-64`}
            >
              {cash.sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {dateTimeLabel(s.openedAt)} → {s.closedAt ? timeLabel(s.closedAt) : "ahora"} ·{" "}
                  {s.openedByName ?? "—"}
                  {s.status === "abierta" ? " · abierta" : ""}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label="Día">
            <select
              value={histDay}
              onChange={(e) => setHistDay(e.target.value)}
              className={`${inputCls} w-40`}
            >
              {dayOptions.map((d) => (
                <option key={d} value={d}>
                  {new Date(`${d}T12:00:00`).toLocaleDateString("es-CL", {
                    weekday: "short",
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                  })}
                </option>
              ))}
            </select>
          </Field>
        )}
        <p className="ml-auto text-xs text-ink/60">
          {historyRows.length} cobro(s) · propinas {formatCLP(historyTips)}
        </p>
      </div>

      {/* Quién abrió y quién cerró el turno seleccionado */}
      {histScope === "turno" && histSession && !mine && (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border-2 border-ink bg-card p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/45">
              Abrió el turno
            </p>
            <p className="font-display text-sm font-bold">{histSession.openedByName ?? "—"}</p>
            <p className="text-[11px] text-ink/60">{dateTimeLabel(histSession.openedAt)}</p>
          </div>
          <div className="rounded-xl border-2 border-ink bg-card p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/45">
              Cerró el turno
            </p>
            <p className="font-display text-sm font-bold">
              {histSession.closedAt ? (histSession.closedByName ?? "—") : "Sigue abierto"}
            </p>
            <p className="text-[11px] text-ink/60">
              {histSession.closedAt ? dateTimeLabel(histSession.closedAt) : "—"}
            </p>
          </div>
          <div className="rounded-xl border-2 border-ink bg-card p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/45">
              Fondo inicial
            </p>
            <p className="font-display text-sm font-bold">{formatCLP(histSession.openingAmount)}</p>
          </div>
          <div className="rounded-xl border-2 border-ink bg-card p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/45">
              Ventas del turno
            </p>
            <p className="font-display text-sm font-bold">{formatCLP(historyTotal)}</p>
          </div>
        </div>
      )}

      <div className="pop-lg rounded-2xl border-2 border-ink bg-card">
        <div className="hidden grid-cols-12 gap-2 border-b-2 border-ink px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50 lg:grid">
          <span className="col-span-2">Ticket</span>
          <span className="col-span-2">Mesa · hora</span>
          <span className="col-span-3">Forma de pago</span>
          <span className="col-span-2 text-right">Propina</span>
          <span className="col-span-2 text-right">Total</span>
          <span className="col-span-1 text-right">Boleta</span>
        </div>
        {historyRows.map(({ cash: c, payment: p }) => (
          <div
            key={c.id}
            className="grid grid-cols-2 items-start gap-2 border-b border-ink/15 px-3 py-3 sm:px-4 lg:grid-cols-12 lg:items-center"
          >
            <span className="min-w-0 text-sm font-semibold lg:col-span-2">
              {c.ticket}
              {p?.receiptNumber ? (
                <span className="block text-[10px] text-ink/45">N° {p.receiptNumber}</span>
              ) : null}
            </span>
            <span className="min-w-0 text-right text-sm text-ink/60 lg:col-span-2 lg:text-left">
              {c.tableCode} · {p?.time ?? timeLabel(c.createdAt)}
              {histScope === "dia" ? (
                <span className="block text-[10px] text-ink/45">
                  {new Date(c.createdAt).toLocaleDateString("es-CL", {
                    day: "2-digit",
                    month: "2-digit",
                  })}
                </span>
              ) : null}
            </span>
            <span className="col-span-2 min-w-0 text-xs lg:col-span-3">
              {p?.breakdown && p.breakdown.length
                ? chargesLabel(
                    p.breakdown.map((x) => ({
                      id: x.method,
                      method: x.method as PayMethod,
                      amount: x.amount,
                    })),
                    formatCLP,
                  )
                : METHOD_LABEL[p?.method ?? c.method]}
              {p?.discount ? (
                <span className="block text-[10px] text-ink/50">
                  Descuento {formatCLP(p.discount)}
                </span>
              ) : null}
              {p?.change ? (
                <span className="block text-[10px] text-ink/50">Vuelto {formatCLP(p.change)}</span>
              ) : null}
              <span className="block text-[10px] text-ink/45">
                {[
                  c.waiterName ? `garzón ${c.waiterName}` : "",
                  c.cashierName ? `caja ${c.cashierName}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <span className="min-w-0 text-sm lg:col-span-2 lg:text-right">
              <span className="text-[10px] uppercase tracking-[0.12em] text-ink/50 lg:hidden">
                Propina{" "}
              </span>
              {formatCLP(p?.tip ?? c.tip ?? 0)}
            </span>
            <span className="min-w-0 text-right font-display text-sm font-bold lg:col-span-2">
              {formatCLP(p?.amount ?? c.amount)}
            </span>
            <span className="col-span-2 flex flex-wrap gap-1.5 lg:col-span-1 lg:flex-col lg:items-end lg:gap-1">
              {p ? (
                <>
                  <button
                    onClick={() => printPaid(p, "boleta")}
                    className="flex-1 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-[11px] font-semibold lg:w-full lg:flex-none"
                  >
                    Imprimir
                  </button>
                  <button
                    onClick={() => void sharePaid(p, "boleta")}
                    className="flex-1 rounded-lg border-2 border-ink bg-butter/60 px-2 py-1 text-[11px] font-semibold lg:w-full lg:flex-none"
                  >
                    Enviar
                  </button>
                  <button
                    onClick={() => anular(p)}
                    className="flex-1 rounded-lg border-2 border-ink bg-coral px-2 py-1 text-[11px] font-semibold text-coral-foreground lg:w-full lg:flex-none"
                  >
                    Anular
                  </button>
                </>
              ) : (
                <span className="text-[10px] text-ink/40">sólo lectura</span>
              )}
            </span>
          </div>
        ))}
        {historyRows.length === 0 && (
          <p className="p-6 text-center text-sm text-ink/50">
            No hay cobros en este {histScope === "turno" ? "turno" : "día"}.
          </p>
        )}
      </div>
    </>
  );
}
