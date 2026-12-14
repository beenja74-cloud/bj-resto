import type { CashSessions } from "@/hooks/pos/use-cash-sessions";
import { formatCLP } from "@/lib/pos-data";

import { card } from "./styles";

/** Reportes del turno: ventas por garzón, gastos por categoría y ventas por hora. */
export function ShiftReports({ data }: { data: CashSessions }) {
  const { waiterRows, expenseRows, hourRows, peakHour } = data;

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      <div className={`${card} lg:col-span-2`}>
        <h2 className="mb-3 font-display text-lg font-semibold">Ventas por garzón</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b-2 border-ink text-left text-[11px] uppercase tracking-[0.14em] text-ink/50">
                <th className="py-2">Garzón</th>
                <th className="py-2">Cobros</th>
                <th className="py-2">Comensales</th>
                <th className="py-2">Propinas</th>
                <th className="py-2">Ticket prom.</th>
                <th className="py-2 text-right">Ventas</th>
              </tr>
            </thead>
            <tbody>
              {waiterRows.map((r) => (
                <tr key={r.name} className="border-b border-ink/15">
                  <td className="py-2 font-semibold">{r.name}</td>
                  <td className="py-2">{r.cobros}</td>
                  <td className="py-2">{r.comensales}</td>
                  <td className="py-2">{formatCLP(r.propinas)}</td>
                  <td className="py-2">{formatCLP(r.ticketPromedio)}</td>
                  <td className="py-2 text-right font-display font-bold">{formatCLP(r.ventas)}</td>
                </tr>
              ))}
              {waiterRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-ink/50">
                    Sin ventas registradas en este turno.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {peakHour && (
          <p className="mt-3 text-sm text-ink/60">
            Hora peak: <strong>{peakHour.hour}</strong> · {formatCLP(peakHour.ventas)} en{" "}
            {peakHour.cobros} cobro(s).
          </p>
        )}
      </div>

      <div className={card}>
        <h2 className="mb-3 font-display text-lg font-semibold">Retiros y gastos</h2>
        <div className="space-y-1.5">
          {expenseRows.map((r) => (
            <div key={r.category} className="flex items-center justify-between text-sm">
              <span className="truncate">
                {r.category} <span className="text-ink/50">· {r.count}</span>
              </span>
              <span className="font-display font-bold">{formatCLP(r.total)}</span>
            </div>
          ))}
          {expenseRows.length === 0 && (
            <p className="text-sm text-ink/50">Sin retiros ni gastos en este turno.</p>
          )}
        </div>
        <div className="mt-3 border-t-2 border-ink pt-2">
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50">
            Ventas por hora
          </h3>
          {hourRows.map((r) => (
            <div key={r.hour} className="flex items-center gap-2 text-sm">
              <span className="w-12 shrink-0 font-semibold">{r.hour}</span>
              <span
                className="h-2 rounded-full bg-ink/70"
                style={{
                  width: `${Math.max(4, Math.round((r.ventas / (peakHour?.ventas || 1)) * 100))}%`,
                }}
              />
              <span className="ml-auto text-[12px] text-ink/60">{formatCLP(r.ventas)}</span>
            </div>
          ))}
          {hourRows.length === 0 && <p className="text-sm text-ink/50">Sin cobros aún.</p>}
        </div>
      </div>
    </div>
  );
}
