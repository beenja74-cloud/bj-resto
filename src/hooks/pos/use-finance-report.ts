import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { formatCLP } from "@/lib/pos-data";
import { useCash } from "@/store/cash-store";
import { useFinance } from "@/store/finance-store";
import { useAuth } from "@/lib/auth-context";
import { METHODS } from "@/lib/cash";
import {
  RANGE_LABEL,
  byDay,
  byExpenseCategory,
  byHour,
  byMargin,
  byProduct,
  byWaiter,
  computeKpis,
  inPeriod,
  monthProjection,
  periodOf,
  pct,
  byWeekday,
  type RangeKey,
} from "@/lib/finance";
import { exportCsv, exportPdf } from "@/lib/exporters";
import { pickProfile, printTextDocVia, type TextDoc } from "@/lib/printers";

export type FinanceTab = "resumen" | "ventas" | "productos" | "margenes" | "costos" | "config";

export const FINANCE_TABS: [FinanceTab, string][] = [
  ["resumen", "Resumen"],
  ["ventas", "Ventas"],
  ["productos", "Productos y margen"],
  ["margenes", "Márgenes por mesa y garzón"],
  ["costos", "Gastos y costos"],
  ["config", "Parámetros"],
];

export interface FinancePeriod {
  from: Date;
  to: Date;
  days: number;
}

/**
 * Periodo inmediatamente anterior, del mismo largo, para comparar tendencias.
 * Termina 1 ms antes de que empiece el periodo actual.
 */
export function previousPeriod(period: FinancePeriod): FinancePeriod {
  const span = period.to.getTime() - period.from.getTime();
  const to = new Date(period.from.getTime() - 1);
  return { from: new Date(to.getTime() - span), to, days: period.days };
}

/** Avance sobre la meta en porcentaje (0 si no hay meta, tope 100). */
export function goalProgress(value: number, goal: number): number {
  if (!goal) return 0;
  return Math.min(100, (value / goal) * 100);
}

/**
 * Toda la lectura y el cálculo de la pantalla de finanzas: rango del periodo,
 * KPIs (y los del periodo anterior para las tendencias), agregaciones y las
 * tres salidas (CSV, PDF e impresión). No renderiza nada.
 */
export function useFinanceReport() {
  const { session } = useAuth();
  const { payments, movements, loading, load, subscribe } = useCash();
  const fin = useFinance();
  const [tab, setTab] = useState<FinanceTab>("resumen");
  const [range, setRange] = useState<RangeKey>("hoy");
  const [custom, setCustom] = useState({ from: "", to: "" });

  useEffect(() => {
    void load(120);
    void fin.load();
    return subscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const period = useMemo(() => periodOf(range, custom), [range, custom]);
  const prevPeriod = useMemo(() => previousPeriod(period), [period]);

  const rows = useMemo(
    () => payments.filter((p) => inPeriod(p.createdAt, period)),
    [payments, period],
  );
  const prevRows = useMemo(
    () => payments.filter((p) => inPeriod(p.createdAt, prevPeriod)),
    [payments, prevPeriod],
  );
  const movs = useMemo(
    () => movements.filter((m) => inPeriod(m.createdAt, period)),
    [movements, period],
  );

  const kpis = computeKpis(rows, movs, fin.settings, fin.costs, period);
  const prevKpis = computeKpis(prevRows, [], fin.settings, fin.costs, prevPeriod);
  const dias = useMemo(() => byDay(rows, fin.costs, period), [rows, fin.costs, period]);
  const horas = useMemo(() => byHour(rows), [rows]);
  const semana = useMemo(() => byWeekday(rows), [rows]);
  const productos = useMemo(() => byProduct(rows, fin.costs), [rows, fin.costs]);
  const garzones = useMemo(() => byWaiter(rows), [rows]);
  const margenesMesa = useMemo(() => byMargin(rows, fin.costs, "table"), [rows, fin.costs]);
  const margenesGarzon = useMemo(() => byMargin(rows, fin.costs, "waiter"), [rows, fin.costs]);
  const gastos = useMemo(() => byExpenseCategory(movs), [movs]);
  const proyeccion = useMemo(() => monthProjection(payments), [payments]);
  const metodos = METHODS.map((m) => ({ name: m, value: kpis.porMetodo[m] })).filter(
    (d) => d.value > 0,
  );

  const metaDia = fin.settings.dailyGoal;
  const metaMes = fin.settings.monthlyGoal;
  const avanceDia = goalProgress(kpis.ventas, metaDia * period.days);
  const avanceMes = goalProgress(proyeccion.acumulado, metaMes);

  const rangeLabel = `${RANGE_LABEL[range]} · ${period.from.toLocaleDateString("es-CL")} a ${period.to.toLocaleDateString("es-CL")}`;

  /**
   * Desglose de IVA del periodo, con la misma regla que la boleta impresa:
   * los precios de la carta llevan IVA incluido y la propina no paga IVA, así
   * que el neto sale de las ventas sin propina.
   */
  const ivaPct = fin.settings.vatRate;
  const desglose = {
    pct: ivaPct,
    bruto: kpis.ventas,
    neto: kpis.neto,
    iva: kpis.iva,
  };

  const resumenRows: (string | number)[][] = [
    ["Cobros", kpis.cobros],
    ["Total cobrado", kpis.cobrado],
    ["Ventas con IVA (sin propina)", kpis.ventas],
    ["Neto sin IVA", kpis.neto],
    [`IVA (${ivaPct}%)`, kpis.iva],

    ["Propinas", kpis.propinas],
    ["Descuentos", kpis.descuentos],
    ["Costo de mercadería", kpis.cogs],
    ["Margen bruto", kpis.margenBruto],
    ["Comisiones medios de pago", kpis.comisiones],
    ["Gastos del periodo", kpis.gastos],
    ["Costos fijos prorrateados", kpis.costosFijos],
    ["Utilidad estimada", kpis.utilidad],
    ["Ticket promedio", kpis.ticketPromedio],
    ["Venta por comensal", kpis.ventaPorComensal],
  ];

  async function excel() {
    await exportCsv(`finanzas-${range}`, [
      { name: "Resumen", rows: [["Indicador", "Valor"], ...resumenRows] },
      {
        name: "Por día",
        rows: [
          ["Día", "Ventas", "Propinas", "Cobros", "Comensales", "Costo", "Margen"],
          ...dias.map((d) => [
            d.key,
            d.ventas,
            d.propinas,
            d.cobros,
            d.comensales,
            d.cogs,
            d.margen,
          ]),
        ],
      },
      {
        name: "Productos",
        rows: [
          [
            "Producto",
            "Unidades",
            "Precio unit.",
            "Costo unit.",
            "Venta",
            "Costo",
            "Margen",
            "Margen %",
            "Participación %",
          ],
          ...productos.map((p) => [
            p.name,
            p.unidades,
            p.precioUnit,
            p.costoUnit,
            p.venta,
            p.costo,
            p.margen,
            Number(p.margenPct.toFixed(1)),
            Number(p.participacion.toFixed(1)),
          ]),
        ],
      },
      {
        name: "Margen por mesa",
        rows: [
          ["Mesa", "Cobros", "Unidades", "Venta", "Costo", "Margen", "Margen %"],
          ...margenesMesa.map((m) => [
            m.label,
            m.cobros,
            m.unidades,
            m.venta,
            m.costo,
            m.margen,
            Number(m.margenPct.toFixed(1)),
          ]),
        ],
      },
      {
        name: "Margen por garzón",
        rows: [
          ["Garzón", "Cobros", "Unidades", "Venta", "Costo", "Margen", "Margen %"],
          ...margenesGarzon.map((m) => [
            m.label,
            m.cobros,
            m.unidades,
            m.venta,
            m.costo,
            m.margen,
            Number(m.margenPct.toFixed(1)),
          ]),
        ],
      },
      {
        name: "Garzones",
        rows: [
          ["Garzón", "Ventas", "Cobros", "Ticket", "Propinas", "Propina %"],
          ...garzones.map((g) => [
            g.name,
            g.ventas,
            g.cobros,
            g.ticket,
            g.propinas,
            Number(g.propinaPct.toFixed(1)),
          ]),
        ],
      },
      {
        name: "Gastos",
        rows: [
          ["Categoría", "Total", "Movimientos", "% del gasto"],
          ...gastos.map((g) => [g.category, g.total, g.movimientos, Number(g.pct.toFixed(1))]),
        ],
      },
    ]);
  }

  async function pdf() {
    await exportPdf({
      fileName: `finanzas-${range}.pdf`,
      title: `Reporte financiero · ${fin.settings.businessName}`,
      subtitle: rangeLabel,
      meta: [
        ["Ventas", formatCLP(kpis.ventas)],
        ["Margen bruto", `${formatCLP(kpis.margenBruto)} (${pct(kpis.margenPct)})`],
        ["Utilidad estimada", `${formatCLP(kpis.utilidad)} (${pct(kpis.utilidadPct)})`],
      ],
      tables: [
        {
          title: "Resumen financiero",
          head: ["Indicador", "Valor"],
          body: resumenRows.map(([k, v]) => [
            String(k),
            typeof v === "number" && String(k) !== "Cobros" ? formatCLP(v) : String(v),
          ]),
        },
        {
          title: "Top productos por venta",
          head: ["Producto", "Unid.", "Venta", "Margen", "Margen %"],
          body: productos
            .slice(0, 20)
            .map((p) => [
              p.name,
              p.unidades,
              formatCLP(p.venta),
              formatCLP(p.margen),
              pct(p.margenPct),
            ]),
        },
        {
          title: "Gastos por categoría",
          head: ["Categoría", "Total", "Movimientos"],
          body: gastos.map((g) => [g.category, formatCLP(g.total), g.movimientos]),
        },
      ],
      footer: `Generado el ${new Date().toLocaleString("es-CL")}`,
    });
  }

  async function imprimirReporte() {
    const doc: TextDoc = {
      title: "REPORTE FINANCIERO",
      subtitle: `${fin.settings.businessName} · ${rangeLabel}`,
      lines: [
        { type: "row", left: "Cobros", right: String(kpis.cobros) },
        { type: "row", left: "Ventas", right: formatCLP(kpis.ventas) },
        { type: "row", left: "Propinas", right: formatCLP(kpis.propinas) },
        { type: "row", left: "Neto sin IVA", right: formatCLP(kpis.neto) },
        { type: "row", left: `IVA (${ivaPct}%)`, right: formatCLP(kpis.iva) },
        { type: "rule" },
        { type: "row", left: "Costo mercadería", right: formatCLP(kpis.cogs) },
        { type: "row", left: "Comisiones", right: formatCLP(kpis.comisiones) },
        { type: "row", left: "Gastos", right: formatCLP(kpis.gastos) },
        { type: "row", left: "Costos fijos", right: formatCLP(kpis.costosFijos) },
        { type: "big", left: "UTILIDAD", right: formatCLP(kpis.utilidad) },
        { type: "rule" },
        ...METHODS.map((m) => ({
          type: "row" as const,
          left: m,
          right: formatCLP(kpis.porMetodo[m]),
        })),
      ],
      footer: new Date().toLocaleString("es-CL"),
    };
    const profile = pickProfile(fin.printers, "reporte");
    const res = await printTextDocVia(profile, doc);
    void fin.logJob({
      profile,
      doc: "reporte",
      status: res.ok ? "ok" : "error",
      detail: res.detail ?? "",
      actorName: session?.name ?? null,
    });
    if (!res.ok) toast.error(`Impresora: ${res.detail} · se abrió el diálogo del navegador`);
  }

  return {
    fin,
    loading,
    tab,
    setTab,
    range,
    setRange,
    custom,
    setCustom,
    period,
    kpis,
    prevKpis,
    desglose,
    dias,
    horas,
    semana,
    productos,
    margenesMesa,
    margenesGarzon,
    garzones,
    gastos,
    proyeccion,
    metodos,
    movs,
    rangeLabel,
    metaDia,
    metaMes,
    avanceDia,
    avanceMes,
    excel,
    pdf,
    imprimirReporte,
  };
}

export type FinanceReport = ReturnType<typeof useFinanceReport>;
