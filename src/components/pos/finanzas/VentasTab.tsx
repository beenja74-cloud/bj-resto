import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCLP } from "@/lib/pos-data";
import { pct } from "@/lib/finance";
import { card, PALETTE } from "./styles";
import type { FinanceReport } from "@/hooks/pos/use-finance-report";

export function VentasTab({ r }: { r: FinanceReport }) {
  const { horas, semana, garzones, desglose, rangeLabel } = r;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className={`${card} lg:col-span-2`}>
        <p className="text-sm font-semibold">Ventas del periodo con IVA desglosado</p>
        <p className="mb-3 text-xs text-ink/60">
          {rangeLabel} · precios con IVA incluido, la propina no paga IVA
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border-2 border-ink/15 px-3 py-2">
            <p className="text-xs text-ink/60">Neto sin IVA</p>
            <p className="text-lg font-bold">{formatCLP(desglose.neto)}</p>
          </div>
          <div className="rounded-xl border-2 border-ink/15 px-3 py-2">
            <p className="text-xs text-ink/60">IVA ({desglose.pct}%)</p>
            <p className="text-lg font-bold">{formatCLP(desglose.iva)}</p>
          </div>
          <div className="rounded-xl border-2 border-ink px-3 py-2">
            <p className="text-xs text-ink/60">Total ventas</p>
            <p className="text-lg font-bold">{formatCLP(desglose.bruto)}</p>
          </div>
        </div>
      </div>

      <div className={card}>
        <p className="mb-2 text-sm font-semibold">Ritmo por hora</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={horas}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="hora" fontSize={11} />
              <YAxis fontSize={11} width={70} tickFormatter={(v) => formatCLP(Number(v))} />
              <Tooltip formatter={(v) => formatCLP(Number(v))} />
              <Bar dataKey="ventas" fill={PALETTE[1]} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className={card}>
        <p className="mb-2 text-sm font-semibold">Ventas por día de la semana</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={semana}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="dia" fontSize={10} />
              <YAxis fontSize={11} width={70} tickFormatter={(v) => formatCLP(Number(v))} />
              <Tooltip formatter={(v) => formatCLP(Number(v))} />
              <Line type="monotone" dataKey="ventas" stroke={PALETTE[0]} strokeWidth={3} dot />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className={`${card} lg:col-span-2`}>
        <p className="mb-2 text-sm font-semibold">Desempeño por garzón</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase text-ink/50">
              <tr>
                <th className="py-1">Garzón</th>
                <th>Ventas</th>
                <th>Cobros</th>
                <th>Ticket</th>
                <th>Comensales</th>
                <th>Propinas</th>
                <th>% propina</th>
              </tr>
            </thead>
            <tbody>
              {garzones.map((g) => (
                <tr key={g.name} className="border-t border-ink/10">
                  <td className="py-1.5 font-semibold">{g.name}</td>
                  <td>{formatCLP(g.ventas)}</td>
                  <td>{g.cobros}</td>
                  <td>{formatCLP(g.ticket)}</td>
                  <td>{g.comensales}</td>
                  <td>{formatCLP(g.propinas)}</td>
                  <td>{pct(g.propinaPct)}</td>
                </tr>
              ))}
              {garzones.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-3 text-center text-ink/50">
                    Sin cobros en el periodo
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
