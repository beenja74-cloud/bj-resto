import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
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
import { FileDown, FileSpreadsheet, Radio } from "lucide-react";
import { AppShell } from "@/components/pos/AppShell";
import { BusyButton } from "@/components/pos/Loaders";
import { formatCLP } from "@/lib/pos-data";
import { useCash, openSessionOf } from "@/store/cash-store";
import { activePayments, summarize, timeLabel, METHODS, type CashPayment } from "@/lib/cash";
import { exportCsv, exportPdf } from "@/lib/exporters";

export const Route = createFileRoute("/dashboard")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
      { title: "Dashboard en tiempo real · BJresto" },
      {
        name: "description",
        content:
          "Ventas del día, ritmo por hora, mezcla de métodos de pago y desempeño de garzones actualizados en vivo.",
      },
      { property: "og:title", content: "Dashboard en tiempo real · BJresto" },
      {
        property: "og:description",
        content: "Métricas del servicio actualizadas en vivo con Realtime.",
      },
    ],
  }),
  component: DashboardPage,
});

const card = "min-w-0 rounded-2xl border-2 border-ink bg-card p-4";
const PALETTE = ["oklch(0.72 0.17 45)", "oklch(0.85 0.17 95)", "oklch(0.78 0.16 145)"];

type Range = "hoy" | "7d" | "30d";

function startOf(range: Range): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (range === "7d") d.setDate(d.getDate() - 6);
  if (range === "30d") d.setDate(d.getDate() - 29);
  return d.getTime();
}

function DashboardPage() {
  const { payments, movements, sessions, loading, error, syncedAt, load, subscribe } = useCash();
  const [range, setRange] = useState<Range>("hoy");

  useEffect(() => {
    void load();
    return subscribe();
  }, [load, subscribe]);

  const from = startOf(range);
  const rows = useMemo<CashPayment[]>(
    // Los cobros anulados quedan fuera de todo cálculo (sólo auditoría).
    () => activePayments(payments).filter((p) => new Date(p.createdAt).getTime() >= from),
    [payments, from],
  );
  const open = openSessionOf(sessions);
  const summary = summarize(rows, [], 0);

  const porHora = useMemo(() => {
    const map = new Map<number, { hora: string; ventas: number; cobros: number }>();
    for (let h = 0; h < 24; h += 1)
      map.set(h, { hora: `${String(h).padStart(2, "0")}h`, ventas: 0, cobros: 0 });
    for (const p of rows) {
      const h = new Date(p.createdAt).getHours();
      const slot = map.get(h)!;
      slot.ventas += p.amount;
      slot.cobros += 1;
    }
    const list = [...map.values()];
    const first = list.findIndex((s) => s.cobros > 0);
    const last = list.map((s) => s.cobros > 0).lastIndexOf(true);
    return first === -1 ? list.slice(10, 24) : list.slice(Math.max(0, first - 1), last + 2);
  }, [rows]);

  const porMetodo = useMemo(
    () => METHODS.map((m) => ({ name: m, value: summary.porMetodo[m] })).filter((d) => d.value > 0),
    [summary],
  );

  const porGarzon = useMemo(() => {
    const map = new Map<
      string,
      { name: string; ventas: number; cobros: number; propinas: number }
    >();
    for (const p of rows) {
      const key = p.waiterName ?? "Sin asignar";
      const cur = map.get(key) ?? { name: key, ventas: 0, cobros: 0, propinas: 0 };
      cur.ventas += p.amount;
      cur.propinas += p.tip;
      cur.cobros += 1;
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => b.ventas - a.ventas);
  }, [rows]);

  const movimientosRango = useMemo(
    () => movements.filter((m) => new Date(m.createdAt).getTime() >= from),
    [movements, from],
  );

  const metrics: Array<[string, string]> = [
    ["Ventas", formatCLP(summary.ventas)],
    ["Cobros", String(summary.cobros)],
    ["Ticket promedio", formatCLP(summary.ticketPromedio)],
    ["Propinas", formatCLP(summary.propinas)],
    ["Comensales", String(summary.comensales)],
    ["Caja", open ? "Abierta" : "Cerrada"],
  ];

  async function excel() {
    await exportCsv(`dashboard-${range}`, [
      {
        name: "Resumen",
        rows: [
          ["Rango", range],
          ...metrics.map(([k, v]) => [k, v]),
          [],
          ["Método", "Monto"],
          ...METHODS.map((m) => [m, summary.porMetodo[m]]),
        ],
      },
      {
        name: "Por hora",
        rows: [["Hora", "Ventas", "Cobros"], ...porHora.map((h) => [h.hora, h.ventas, h.cobros])],
      },
      {
        name: "Garzones",
        rows: [
          ["Garzón", "Ventas", "Cobros", "Propinas"],
          ...porGarzon.map((g) => [g.name, g.ventas, g.cobros, g.propinas]),
        ],
      },
      {
        name: "Cobros",
        rows: [
          ["Hora", "Ticket", "Mesa", "Método", "Monto", "Propina", "Garzón"],
          ...rows.map((p) => [
            timeLabel(p.createdAt),
            p.ticket,
            p.tableCode,
            p.method,
            p.amount,
            p.tip,
            p.waiterName ?? "—",
          ]),
        ],
      },
    ]);
  }

  async function pdf() {
    await exportPdf({
      fileName: `dashboard-${range}`,
      title: "Dashboard de operación",
      subtitle: `BJresto · rango ${range}`,
      meta: metrics,
      tables: [
        {
          title: "Ventas por hora",
          head: ["Hora", "Ventas", "Cobros"],
          body: porHora.map((h) => [h.hora, formatCLP(h.ventas), String(h.cobros)]),
        },
        {
          title: "Desempeño por garzón",
          head: ["Garzón", "Ventas", "Cobros", "Propinas"],
          body: porGarzon.map((g) => [
            g.name,
            formatCLP(g.ventas),
            String(g.cobros),
            formatCLP(g.propinas),
          ]),
        },
        {
          title: "Movimientos de caja",
          head: ["Hora", "Tipo", "Monto", "Motivo"],
          body: movimientosRango.map((m) => [
            timeLabel(m.createdAt),
            m.kind,
            formatCLP(m.amount),
            m.reason ?? "—",
          ]),
        },
      ],
      footer: `Generado ${new Date().toLocaleString("es-CL")}`,
    });
  }

  return (
    <AppShell view="dashboard" title="Dashboard en tiempo real">
      <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-6">
        {error && (
          <p className="mb-4 rounded-2xl border-2 border-ink bg-coral/25 p-4 text-sm font-semibold">
            {error}
          </p>
        )}

        <div className="mb-4 flex flex-wrap items-center gap-2">
          {(["hoy", "7d", "30d"] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`rounded-xl border-2 border-ink px-3 py-1.5 text-sm font-semibold ${
                range === r ? "bg-ink text-canvas" : "bg-card"
              }`}
            >
              {r === "hoy" ? "Hoy" : r === "7d" ? "7 días" : "30 días"}
            </button>
          ))}
          <span className="flex items-center gap-1.5 rounded-xl border-2 border-ink bg-lime/40 px-2.5 py-1 text-[11px] font-semibold">
            <Radio className={`size-3.5 ${loading ? "animate-ping" : ""}`} /> en vivo ·{" "}
            {syncedAt ? new Date(syncedAt).toLocaleTimeString("es-CL") : "—"}
          </span>
          <div className="ml-auto flex gap-2">
            <BusyButton
              busyLabel="CSV…"
              onClick={excel}
              className="flex items-center gap-2 rounded-xl border-2 border-ink bg-lime/40 px-3 py-2 text-sm font-semibold"
            >
              <FileSpreadsheet className="size-4" /> CSV
            </BusyButton>
            <BusyButton
              busyLabel="PDF…"
              onClick={pdf}
              className="flex items-center gap-2 rounded-xl border-2 border-ink bg-butter/60 px-3 py-2 text-sm font-semibold"
            >
              <FileDown className="size-4" /> PDF
            </BusyButton>
          </div>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {metrics.map(([label, value]) => (
            <div key={label} className={card}>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                {label}
              </p>
              <p className="mt-1 font-display text-xl font-bold">{value}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className={`${card} lg:col-span-2`}>
            <h2 className="mb-3 font-display text-lg font-semibold">Ritmo de ventas por hora</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={porHora}>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.15} />
                  <XAxis dataKey="hora" fontSize={11} />
                  <YAxis fontSize={11} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v) => formatCLP(Number(v))} />
                  <Bar dataKey="ventas" radius={[6, 6, 0, 0]} fill={PALETTE[0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className={card}>
            <h2 className="mb-3 font-display text-lg font-semibold">Métodos de pago</h2>
            {porMetodo.length === 0 ? (
              <p className="text-sm text-ink/50">Sin cobros en el rango.</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={porMetodo}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={85}
                    >
                      {porMetodo.map((entry, i) => (
                        <Cell key={entry.name} fill={PALETTE[i % PALETTE.length]} stroke="black" />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => formatCLP(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className={card}>
            <h2 className="mb-3 font-display text-lg font-semibold">Desempeño por garzón</h2>
            <div className="space-y-2">
              {porGarzon.length === 0 && <p className="text-sm text-ink/50">Sin datos aún.</p>}
              {porGarzon.map((g) => (
                <div key={g.name}>
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span>{g.name}</span>
                    <span>{formatCLP(g.ventas)}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full border border-ink bg-canvas">
                    <div
                      className="h-full bg-lime"
                      style={{
                        width: `${Math.max(4, (g.ventas / (porGarzon[0]?.ventas || 1)) * 100)}%`,
                      }}
                    />
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink/55">
                    {g.cobros} cobros · propinas {formatCLP(g.propinas)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className={card}>
            <h2 className="mb-3 font-display text-lg font-semibold">Últimos cobros</h2>
            <div className="space-y-1.5">
              {rows.slice(0, 12).map((p) => (
                <div key={p.id} className="flex items-center justify-between text-sm">
                  <span className="truncate">
                    {timeLabel(p.createdAt)} · {p.ticket} · {p.tableCode} · {p.method}
                  </span>
                  <span className="font-display font-bold">{formatCLP(p.amount)}</span>
                </div>
              ))}
              {rows.length === 0 && <p className="text-sm text-ink/50">Sin cobros en el rango.</p>}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
