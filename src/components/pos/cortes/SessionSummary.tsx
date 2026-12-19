import { Lock, Unlock } from "lucide-react";

import { CashCount } from "@/components/pos/CashCount";
import { BusyButton } from "@/components/pos/Loaders";
import type { CashClose } from "@/hooks/pos/use-cash-close";
import type { CashSessions } from "@/hooks/pos/use-cash-sessions";
import { METHODS, difference, differenceLabel, timeLabel } from "@/lib/cash";
import { formatCLP } from "@/lib/pos-data";

import { card, chip, input } from "./styles";

/** KPIs del turno. */
export function SessionKpis({ summary }: { summary: CashSessions["summary"] }) {
  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        ["Ventas del turno", formatCLP(summary.ventas)],
        ["Propinas", formatCLP(summary.propinas)],
        ["Cobros", String(summary.cobros)],
        ["Ticket promedio", formatCLP(summary.ticketPromedio)],
      ].map(([label, value]) => (
        <div key={label} className={card}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50">
            {label}
          </p>
          <p className="mt-1 font-display text-2xl font-bold">{value}</p>
        </div>
      ))}
    </div>
  );
}

/** Cuadre por método de pago, arqueo, apertura y cierre del turno. */
export function SessionSummary({ data, close }: { data: CashSessions; close: CashClose }) {
  const { summary, porRevisar, isOpen, active } = data;

  return (
    <div className={`${card} lg:col-span-2`}>
      <h2 className="mb-3 font-display text-lg font-semibold">Cuadre por método de pago</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b-2 border-ink text-left text-[11px] uppercase tracking-[0.14em] text-ink/50">
              <th className="py-2">Método</th>
              <th className="py-2">Esperado</th>
              <th className="py-2">Contado</th>
              <th className="py-2 text-right">Diferencia</th>
            </tr>
          </thead>
          <tbody>
            {METHODS.map((m) => {
              const setter =
                m === "efectivo"
                  ? close.setCountCash
                  : m === "tarjeta"
                    ? close.setCountCard
                    : close.setCountTransfer;
              const value =
                m === "efectivo"
                  ? close.countCash
                  : m === "tarjeta"
                    ? close.countCard
                    : close.countTransfer;
              const diff = difference(close.shown[m], summary.esperado[m]);
              return (
                <tr key={m} className="border-b border-ink/15">
                  <td className="py-2 capitalize font-semibold">{m}</td>
                  <td className="py-2">{formatCLP(summary.esperado[m])}</td>
                  <td className="py-2">
                    {isOpen && !(m === "efectivo" && close.usaArqueo) ? (
                      <input
                        value={value}
                        onChange={(e) => setter(e.target.value.replace(/\D/g, ""))}
                        placeholder="0"
                        inputMode="numeric"
                        className="w-28 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-sm font-semibold"
                      />
                    ) : (
                      <span>
                        {formatCLP(close.shown[m])}
                        {m === "efectivo" && close.usaArqueo && (
                          <span className="ml-1 text-[11px] text-ink/50">(arqueo)</span>
                        )}
                      </span>
                    )}
                  </td>
                  <td
                    className={`py-2 text-right font-display font-bold ${
                      diff === 0 ? "" : diff > 0 ? "text-lime-foreground" : "text-coral"
                    }`}
                  >
                    {formatCLP(diff)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className={`${chip} bg-canvas`}>
          Fondo inicial {formatCLP(active?.openingAmount ?? 0)}
        </span>
        <span className={`${chip} bg-canvas`}>Ingresos {formatCLP(summary.ingresos)}</span>
        <span className={`${chip} bg-canvas`}>Retiros {formatCLP(summary.retiros)}</span>
        <span className={`${chip} ${close.diffTotal === 0 ? "bg-lime/40" : "bg-coral/30"}`}>
          {differenceLabel(close.diffTotal)} {formatCLP(Math.abs(close.diffTotal))}
        </span>
      </div>

      {porRevisar.length > 0 && (
        <div className="mt-3 rounded-xl border-2 border-ink bg-butter/70 px-3 py-2">
          <p className="text-sm font-semibold">
            Revisión manual pendiente · {porRevisar.length} cobro(s) electrónico(s) sin conexión
          </p>
          <p className="text-[11px] text-ink/70">
            Compara cada uno con el comprobante del POS de tarjeta o el portal del banco.
          </p>
          <ul className="mt-1 space-y-0.5 text-[12px]">
            {porRevisar.map((p) => (
              <li key={p.id} className="flex justify-between gap-2">
                <span className="truncate">
                  {timeLabel(p.createdAt)} · mesa {p.tableCode} · {p.method}
                </span>
                <span className="font-semibold">{formatCLP(p.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {isOpen ? (
        <div className="mt-4 space-y-3">
          {data.openTables.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border-2 border-ink bg-butter/70 px-3 py-2 text-sm"
            >
              <p className="font-semibold">
                No puedes cerrar la caja todavía: hay {data.openTables.length} mesa(s) abierta(s).
              </p>
              <p className="mt-1 text-xs text-ink/70">
                Cobra las mesas por pagar o resuelve las mesas huérfanas desde la confirmación de
                cierre.
              </p>
            </div>
          )}
          <CashCount
            counts={close.denoms}
            onChange={close.setDenoms}
            expected={summary.esperado.efectivo}
          />
          <textarea
            value={close.closeNotes}
            onChange={(e) => close.setCloseNotes(e.target.value)}
            placeholder="Observaciones del cierre (opcional)"
            className={`${input} min-h-[64px]`}
          />
          <button
            onClick={() => close.setConfirmClose(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-coral px-4 py-2.5 text-sm font-semibold text-coral-foreground"
          >
            <Lock className="size-4" /> Cerrar caja y generar corte
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {active?.notes && <p className="text-sm text-ink/60">Notas: {active.notes}</p>}
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm font-semibold">
              Fondo inicial
              <input
                value={close.opening}
                onChange={(e) => close.setOpening(e.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                className={`${input} mt-1 w-40`}
              />
            </label>
            <BusyButton
              onClick={close.abrir}
              className="flex items-center gap-2 rounded-xl border-2 border-ink bg-lime/50 px-4 py-2.5 text-sm font-semibold"
            >
              <Unlock className="size-4" /> Abrir caja
            </BusyButton>
          </div>
        </div>
      )}
    </div>
  );
}
