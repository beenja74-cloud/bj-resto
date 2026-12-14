import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingUp } from "lucide-react";
import { formatCLP } from "@/lib/pos-data";
import { delta, pct } from "@/lib/finance";
import { Kpi } from "./Kpi";
import { card, PALETTE } from "./styles";
import type { FinanceReport } from "@/hooks/pos/use-finance-report";

export function ResumenTab({ r }: { r: FinanceReport }) {
  const { kpis, prevKpis, fin, period, dias, metodos, proyeccion } = r;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Kpi
          label="Ventas"
          value={formatCLP(kpis.ventas)}
          hint="sin propina"
          trend={delta(kpis.ventas, prevKpis.ventas)}
        />
        <Kpi
          label="Neto sin IVA"
          value={formatCLP(kpis.neto)}
          hint={`IVA ${formatCLP(kpis.iva)}`}
        />
        <Kpi
          label="Margen bruto"
          value={formatCLP(kpis.margenBruto)}
          hint={pct(kpis.margenPct)}
          trend={delta(kpis.margenBruto, prevKpis.margenBruto)}
        />
        <Kpi
          label="Utilidad estimada"
          value={formatCLP(kpis.utilidad)}
          hint={pct(kpis.utilidadPct)}
        />
        <Kpi
          label="Ticket promedio"
          value={formatCLP(kpis.ticketPromedio)}
          trend={delta(kpis.ticketPromedio, prevKpis.ticketPromedio)}
        />
        <Kpi
          label="Venta / comensal"
          value={formatCLP(kpis.ventaPorComensal)}
          hint={`${kpis.comensales} comensales`}
        />
        <Kpi
          label="Propinas"
          value={formatCLP(kpis.propinas)}
          hint={`equipo ${formatCLP(kpis.propinaEquipo)}`}
        />
        <Kpi label="Descuentos" value={formatCLP(kpis.descuentos)} />
        <Kpi label="Costo mercadería" value={formatCLP(kpis.cogs)} />
        <Kpi
          label="Comisiones"
          value={formatCLP(kpis.comisiones)}
          hint={`tarjeta ${fin.settings.cardFee}%`}
        />
        <Kpi
          label="Gastos"
          value={formatCLP(kpis.gastos)}
          hint={`retiros ${formatCLP(kpis.retiros)}`}
        />
        <Kpi
          label="Costos fijos"
          value={formatCLP(kpis.costosFijos)}
          hint={`${period.days} día(s)`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className={`${card} lg:col-span-2`}>
          <p className="mb-2 text-sm font-semibold">Ventas y margen por día</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dias}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="label" fontSize={11} />
                <YAxis fontSize={11} width={70} tickFormatter={(v) => formatCLP(Number(v))} />
                <Tooltip formatter={(v) => formatCLP(Number(v))} />
                <Bar dataKey="ventas" fill={PALETTE[0]} radius={[6, 6, 0, 0]} />
                <Bar dataKey="margen" fill={PALETTE[2]} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={card}>
          <p className="mb-2 text-sm font-semibold">Metas y proyección</p>
          <div className="space-y-3 text-sm">
            <div>
              <div className="flex justify-between text-[11px] text-ink/60">
                <span>Meta del periodo</span>
                <span>{formatCLP(r.metaDia * period.days)}</span>
              </div>
              <div className="mt-1 h-3 rounded-full border-2 border-ink bg-canvas">
                <div className="h-full rounded-full bg-lime" style={{ width: `${r.avanceDia}%` }} />
              </div>
              <p className="mt-1 text-[11px] font-semibold">{r.avanceDia.toFixed(0)}% alcanzado</p>
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-ink/60">
                <span>Meta mensual</span>
                <span>{formatCLP(r.metaMes)}</span>
              </div>
              <div className="mt-1 h-3 rounded-full border-2 border-ink bg-canvas">
                <div
                  className="h-full rounded-full bg-coral"
                  style={{ width: `${r.avanceMes}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] font-semibold">
                {formatCLP(proyeccion.acumulado)} acumulado ({proyeccion.diasTranscurridos}/
                {proyeccion.diasMes} días)
              </p>
            </div>
            <div className="rounded-xl border-2 border-ink bg-canvas p-2.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink/60">
                <TrendingUp className="size-3.5" /> Proyección del mes
              </p>
              <p className="font-display text-xl font-bold">{formatCLP(proyeccion.proyectado)}</p>
              <p className="text-[11px] text-ink/50">
                Promedio diario {formatCLP(proyeccion.promedioDiario)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <p className="mb-2 text-sm font-semibold">Mezcla de medios de pago</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={metodos} dataKey="value" nameKey="name" outerRadius={80} label>
                  {metodos.map((_, i) => (
                    <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => formatCLP(Number(v))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className={card}>
          <p className="mb-2 text-sm font-semibold">Desglose de la utilidad</p>
          <ul className="space-y-1 text-sm">
            {[
              ["Neto sin IVA", kpis.neto],
              ["− Costo mercadería", -kpis.cogs],
              ["− Comisiones", -kpis.comisiones],
              ["− Gastos", -kpis.gastos],
              ["− Costos fijos", -kpis.costosFijos],
            ].map(([label, value]) => (
              <li key={String(label)} className="flex justify-between border-b border-ink/10 py-1">
                <span>{label}</span>
                <b>{formatCLP(Number(value))}</b>
              </li>
            ))}
            <li className="flex justify-between pt-1 font-display text-lg font-bold">
              <span>Utilidad</span>
              <span>{formatCLP(kpis.utilidad)}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
