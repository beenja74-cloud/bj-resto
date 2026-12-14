import { isVoided, timeLabel, type CashPayment } from "@/lib/cash";
import { formatCLP } from "@/lib/pos-data";

import { card } from "./styles";

/** Listado de cobros asociados al corte visible. */
export function PaymentsTable({
  payments,
  loading,
}: {
  payments: CashPayment[];
  loading: boolean;
}) {
  return (
    <div className={`${card} mt-4`}>
      <h2 className="mb-3 font-display text-lg font-semibold">
        Cobros del turno {loading && <span className="text-xs text-ink/50">actualizando…</span>}
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b-2 border-ink text-left text-[11px] uppercase tracking-[0.14em] text-ink/50">
              <th className="py-2">Hora</th>
              <th className="py-2">Ticket</th>
              <th className="py-2">Mesa</th>
              <th className="py-2">Método</th>
              <th className="py-2">Garzón</th>
              <th className="py-2 text-right">Monto</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr
                key={p.id}
                className={`border-b border-ink/15 ${isVoided(p) ? "text-ink/40 line-through" : ""}`}
              >
                <td className="py-2">{timeLabel(p.createdAt)}</td>
                <td className="py-2 font-semibold">{p.ticket}</td>
                <td className="py-2">{p.tableCode}</td>
                <td className="py-2 capitalize">
                  {p.breakdown && p.breakdown.length > 1
                    ? p.breakdown.map((c) => `${c.method} ${formatCLP(c.amount)}`).join(" · ")
                    : p.method}
                  {isVoided(p) && " · anulado"}
                </td>
                <td className="py-2">{p.waiterName ?? "—"}</td>
                <td className="py-2 text-right font-display font-bold">{formatCLP(p.amount)}</td>
              </tr>
            ))}
            {payments.length === 0 && (
              <tr>
                <td colSpan={6} className="py-4 text-center text-ink/50">
                  Aún no hay cobros asociados a este corte.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
