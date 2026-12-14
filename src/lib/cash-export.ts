import {
  METHODS,
  MOVEMENT_LABEL,
  dateTimeLabel,
  denominationRows,
  denominationTotal,
  difference,
  differenceLabel,
  summarize,
  timeLabel,
  byExpenseCategory,
  byHour,
  byWaiter,
  type CashPayment,
  type CashMovement,
  type CashSession,
  type DenominationCount,
  type ShiftHandover,
} from "@/lib/cash";
import { exportCsv, exportPdf } from "@/lib/exporters";
import { formatCLP } from "@/lib/pos-data";

export interface CashExportArgs {
  active: CashSession;
  summary: ReturnType<typeof summarize>;
  /** Contado que se muestra en pantalla (arqueo o lo tecleado). */
  shown: Record<"efectivo" | "tarjeta" | "transferencia", number>;
  diffTotal: number;
  payments: CashPayment[];
  movements: CashMovement[];
  handovers: ShiftHandover[];
  waiterRows: ReturnType<typeof byWaiter>;
  expenseRows: ReturnType<typeof byExpenseCategory>;
  hourRows: ReturnType<typeof byHour>;
  denoms: DenominationCount;
  actorName: string | null;
}

function stampOf(active: CashSession): string {
  return dateTimeLabel(active.openedAt).replace(/[/:\s]/g, "-");
}

/** CSV del corte: resumen, cobros, movimientos, reportes y arqueo. */
export async function exportCashXlsx(a: CashExportArgs): Promise<void> {
  const denomTotal = denominationTotal(a.denoms);
  await exportCsv(`corte-caja-${stampOf(a.active)}`, [
    {
      name: "Resumen",
      rows: [
        ["Corte de caja", ""],
        ["Apertura", dateTimeLabel(a.active.openedAt)],
        ["Cierre", dateTimeLabel(a.active.closedAt)],
        ["Abrió", a.active.openedByName ?? "—"],
        ["Cerró", a.active.closedByName ?? "—"],
        ["Fondo inicial", a.active.openingAmount],
        [],
        ["Método", "Esperado", "Contado", "Diferencia"],
        ...METHODS.map((m) => [
          m,
          a.summary.esperado[m],
          a.shown[m],
          difference(a.shown[m], a.summary.esperado[m]),
        ]),
        [],
        ["Ventas", a.summary.ventas],
        ["Propinas", a.summary.propinas],
        ["Cobros", a.summary.cobros],
        ["Comensales", a.summary.comensales],
        ["Ticket promedio", a.summary.ticketPromedio],
        ["Ingresos manuales", a.summary.ingresos],
        ["Retiros y gastos", a.summary.retiros],
        ["Diferencia total", a.diffTotal],
      ],
    },
    {
      name: "Cobros",
      rows: [
        ["Hora", "Ticket", "Mesa", "Método", "Monto", "Propina", "Comensales", "Garzón", "Cajero"],
        ...a.payments.map((p) => [
          timeLabel(p.createdAt),
          p.ticket,
          p.tableCode,
          p.method,
          p.amount,
          p.tip,
          p.guests,
          p.waiterName ?? "—",
          p.cashierName ?? "—",
        ]),
      ],
    },
    {
      name: "Movimientos",
      rows: [
        ["Hora", "Tipo", "Monto", "Motivo", "Responsable"],
        ...a.movements.map((m) => [
          timeLabel(m.createdAt),
          MOVEMENT_LABEL[m.kind],
          m.amount,
          m.reason ?? "—",
          m.staffName ?? "—",
        ]),
      ],
    },
    {
      name: "Cambios de turno",
      rows: [
        ["Hora", "Entrega", "Recibe", "Efectivo contado", "Esperado", "Diferencia", "Notas"],
        ...a.handovers.map((h) => [
          timeLabel(h.createdAt),
          h.fromStaffName ?? "—",
          h.toStaffName ?? "—",
          h.countedCash,
          h.expectedCash,
          h.difference,
          h.notes ?? "—",
        ]),
      ],
    },
    {
      name: "Por garzón",
      rows: [
        ["Garzón", "Cobros", "Ventas", "Propinas", "Comensales", "Ticket promedio"],
        ...a.waiterRows.map((r) => [
          r.name,
          r.cobros,
          r.ventas,
          r.propinas,
          r.comensales,
          r.ticketPromedio,
        ]),
      ],
    },
    {
      name: "Gastos por categoría",
      rows: [
        ["Categoría", "Movimientos", "Total"],
        ...a.expenseRows.map((r) => [r.category, r.count, r.total]),
      ],
    },
    {
      name: "Ventas por hora",
      rows: [["Hora", "Cobros", "Ventas"], ...a.hourRows.map((r) => [r.hour, r.cobros, r.ventas])],
    },
    {
      name: "Arqueo",
      rows: [
        ["Denominación", "Cantidad", "Total"],
        ...denominationRows(a.denoms).map((r) => [r.value, r.qty, r.total]),
        [],
        ["Total contado en efectivo", denomTotal || a.shown.efectivo],
        ["Efectivo esperado", a.summary.esperado.efectivo],
        ["Diferencia", difference(a.shown.efectivo, a.summary.esperado.efectivo)],
      ],
    },
  ]);
}

/** PDF del corte con el mismo contenido que el CSV, ya formateado. */
export async function exportCashPdf(a: CashExportArgs): Promise<void> {
  await exportPdf({
    fileName: `corte-caja-${stampOf(a.active)}`,
    title: "Corte y cuadre de caja",
    subtitle: `BJresto · ${a.active.status === "abierta" ? "Caja abierta" : "Caja cerrada"}`,
    meta: [
      ["Apertura", dateTimeLabel(a.active.openedAt)],
      ["Cierre", dateTimeLabel(a.active.closedAt)],
      ["Responsable apertura", a.active.openedByName ?? "—"],
      ["Responsable cierre", a.active.closedByName ?? "—"],
      ["Fondo inicial", formatCLP(a.active.openingAmount)],
      ["Ventas del turno", formatCLP(a.summary.ventas)],
      ["Propinas", formatCLP(a.summary.propinas)],
      ["Diferencia total", `${formatCLP(a.diffTotal)} · ${differenceLabel(a.diffTotal)}`],
    ],
    tables: [
      {
        title: "Cuadre por método de pago",
        head: ["Método", "Esperado", "Contado", "Diferencia"],
        body: METHODS.map((m) => [
          m,
          formatCLP(a.summary.esperado[m]),
          formatCLP(a.shown[m]),
          formatCLP(difference(a.shown[m], a.summary.esperado[m])),
        ]),
      },
      ...(denominationRows(a.denoms).length
        ? [
            {
              title: "Arqueo del cajón",
              head: ["Denominación", "Cantidad", "Total"],
              body: denominationRows(a.denoms).map((r) => [
                formatCLP(r.value),
                String(r.qty),
                formatCLP(r.total),
              ]),
            },
          ]
        : []),
      {
        title: "Ventas por garzón",
        head: ["Garzón", "Cobros", "Ventas", "Propinas", "Ticket promedio"],
        body: a.waiterRows.map((r) => [
          r.name,
          String(r.cobros),
          formatCLP(r.ventas),
          formatCLP(r.propinas),
          formatCLP(r.ticketPromedio),
        ]),
      },
      {
        title: "Retiros y gastos por categoría",
        head: ["Categoría", "Movimientos", "Total"],
        body: a.expenseRows.map((r) => [r.category, String(r.count), formatCLP(r.total)]),
      },
      {
        title: "Ventas por hora",
        head: ["Hora", "Cobros", "Ventas"],
        body: a.hourRows.map((r) => [r.hour, String(r.cobros), formatCLP(r.ventas)]),
      },
      {
        title: "Cobros del turno",
        head: ["Hora", "Ticket", "Mesa", "Método", "Monto", "Propina"],
        body: a.payments.map((p) => [
          timeLabel(p.createdAt),
          p.ticket,
          p.tableCode,
          p.method,
          formatCLP(p.amount),
          formatCLP(p.tip),
        ]),
      },
      {
        title: "Movimientos de caja",
        head: ["Hora", "Tipo", "Monto", "Motivo", "Responsable"],
        body: a.movements.map((m) => [
          timeLabel(m.createdAt),
          MOVEMENT_LABEL[m.kind],
          formatCLP(m.amount),
          m.reason ?? "—",
          m.staffName ?? "—",
        ]),
      },
      {
        title: "Cambios de turno",
        head: ["Hora", "Entrega", "Recibe", "Contado", "Esperado", "Diferencia"],
        body: a.handovers.map((h) => [
          timeLabel(h.createdAt),
          h.fromStaffName ?? "—",
          h.toStaffName ?? "—",
          formatCLP(h.countedCash),
          formatCLP(h.expectedCash),
          formatCLP(h.difference),
        ]),
      },
    ],
    footer: `Generado ${new Date().toLocaleString("es-CL")} por ${a.actorName ?? "—"}`,
  });
}
