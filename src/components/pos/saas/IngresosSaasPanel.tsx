import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, CircleDollarSign, Clock3, RefreshCw, WalletCards } from "lucide-react";
import { formatCLP } from "@/lib/pos-data";
import {
  etiquetaEstado,
  fetchIngresosResumen,
  fetchPagoHistorial,
  fetchPagosCalendario,
  rangoPorDefecto,
  tonoEstado,
  type EstadoPago,
  type PagoCalendario,
} from "@/lib/saas-finanzas";

const card = "rounded-2xl border-2 border-ink bg-card p-4";
const input = "rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const estados: { value: EstadoPago | ""; label: string }[] = [
  { value: "", label: "Todos los estados" },
  { value: "vencida", label: "Vencidas" },
  { value: "vence_pronto", label: "Vencen pronto" },
  { value: "al_dia", label: "Al día" },
  { value: "sin_pago", label: "Sin pago" },
  { value: "archivada", label: "Archivadas" },
];

export function IngresosSaasPanel() {
  const rango = useMemo(rangoPorDefecto, []);
  const [desde, setDesde] = useState(rango.desde);
  const [hasta, setHasta] = useState(rango.hasta);
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState<EstadoPago | "">("");
  const [seleccionada, setSeleccionada] = useState<PagoCalendario | null>(null);

  const resumen = useQuery({
    queryKey: ["saas", "ingresos", "resumen", desde, hasta],
    queryFn: () => fetchIngresosResumen(desde, hasta),
  });
  const calendario = useQuery({
    queryKey: ["saas", "pagos", "calendario", desde, hasta, busqueda, estado],
    queryFn: () => fetchPagosCalendario({ desde, hasta, busqueda, estado }),
  });

  const filas = calendario.data ?? [];
  const cargar = () => {
    void resumen.refetch();
    void calendario.refetch();
  };
  const exportar = () => exportarCsv(filas, desde, hasta);

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-3`}>
        <div>
          <p className="flex items-center gap-2 font-display text-lg font-semibold">
            <WalletCards className="size-5" aria-hidden /> Ingresos y pagos SaaS
          </p>
          <p className="text-xs text-ink/60">
            Ingreso cobrado por el software. No incluye las ventas de comida de los restaurantes.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-[11px] font-semibold">
            Desde
            <input
              type="date"
              className={input}
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
            />
          </label>
          <label className="grid gap-1 text-[11px] font-semibold">
            Hasta
            <input
              type="date"
              className={input}
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
            />
          </label>
          <button
            className="rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold"
            onClick={cargar}
          >
            <RefreshCw className="mr-1 inline size-3.5" aria-hidden /> Actualizar
          </button>
        </div>
      </section>

      {resumen.isPending ? (
        <p className="text-sm text-ink/60">Calculando ingresos…</p>
      ) : (
        resumen.data && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi
              icon={<CircleDollarSign className="size-4" />}
              label="Ingreso cobrado"
              value={formatCLP(resumen.data.ingresoCobrado)}
              tone="bg-lime/40"
            />
            <Kpi
              icon={<CalendarDays className="size-4" />}
              label="Días vendidos"
              value={String(resumen.data.diasPagados)}
              tone="bg-butter/60"
            />
            <Kpi
              icon={<WalletCards className="size-4" />}
              label="Sucursales pagadoras"
              value={String(resumen.data.sucursalesPagadoras)}
            />
            <Kpi
              icon={<CircleDollarSign className="size-4" />}
              label="Ticket promedio"
              value={formatCLP(resumen.data.ticketPromedio)}
            />
            <Kpi
              icon={<Clock3 className="size-4" />}
              label="Vencidas"
              value={String(resumen.data.sucursalesVencidas)}
              tone="bg-coral/40"
            />
            <Kpi
              icon={<CalendarDays className="size-4" />}
              label="Regalos / pruebas"
              value={`${resumen.data.regalos} / ${resumen.data.pruebas}`}
            />
          </div>
        )
      )}

      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex-1 font-display font-semibold">Calendario de cobertura</h2>
          <button
            className="rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm font-semibold"
            onClick={exportar}
            disabled={!filas.length}
          >
            Exportar CSV
          </button>
          <input
            className={`${input} min-w-48`}
            placeholder="Buscar restaurante o sucursal"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          <select
            className={input}
            value={estado}
            onChange={(e) => setEstado(e.target.value as EstadoPago | "")}
          >
            {estados.map((x) => (
              <option key={x.value} value={x.value}>
                {x.label}
              </option>
            ))}
          </select>
        </div>
        {calendario.isPending ? (
          <p className="text-sm text-ink/60">Cargando calendario…</p>
        ) : filas.length === 0 ? (
          <p className="rounded-xl border-2 border-dashed border-ink px-4 py-6 text-center text-sm text-ink/60">
            No hay sucursales para los filtros seleccionados.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-xs">
              <thead>
                <tr className="border-b-2 border-ink text-[10px] uppercase tracking-wide text-ink/50">
                  <th className="px-2 py-2">Sucursal</th>
                  <th className="px-2 py-2">Estado</th>
                  <th className="px-2 py-2">Cobertura</th>
                  <th className="px-2 py-2">Último pago</th>
                  <th className="px-2 py-2">Periodo</th>
                  <th className="px-2 py-2">Histórico</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {filas.map((fila) => (
                  <tr key={fila.sucursalId} className="border-b border-ink/10">
                    <td className="px-2 py-2">
                      <strong>{fila.restaurante}</strong>
                      <span className="block text-ink/55">{fila.sucursal}</span>
                    </td>
                    <td className="px-2 py-2">
                      <span
                        className={`rounded-lg border-2 border-ink px-2 py-1 font-semibold ${tonoEstado(fila.estado)}`}
                      >
                        {etiquetaEstado(fila.estado)}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      {fila.ultimoDia ?? "—"}
                      <span className="block text-ink/55">{fila.diasRestantes} día(s)</span>
                    </td>
                    <td className="px-2 py-2">
                      {fila.ultimoPago ?? "—"}
                      <span className="block text-ink/55">
                        {fila.ultimoPagoMonto ? formatCLP(fila.ultimoPagoMonto) : "—"}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      {formatCLP(fila.cobradoPeriodo)}
                      <span className="block text-ink/55">{fila.diasPagadosPeriodo} día(s)</span>
                    </td>
                    <td className="px-2 py-2">{formatCLP(fila.cobradoHistorico)}</td>
                    <td className="px-2 py-2">
                      <button
                        className="rounded-lg border-2 border-ink bg-canvas px-2 py-1 font-semibold"
                        onClick={() => setSeleccionada(fila)}
                      >
                        Ver historial
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {seleccionada && (
        <Historial
          sucursal={seleccionada}
          desde={desde}
          hasta={hasta}
          onClose={() => setSeleccionada(null)}
        />
      )}
    </div>
  );
}

function Historial({
  sucursal,
  desde,
  hasta,
  onClose,
}: {
  sucursal: PagoCalendario;
  desde: string;
  hasta: string;
  onClose: () => void;
}) {
  const historial = useQuery({
    queryKey: ["saas", "pagos", "historial", sucursal.sucursalId, desde, hasta],
    queryFn: () => fetchPagoHistorial(sucursal.sucursalId, desde, hasta),
  });
  return (
    <section className={`${card} space-y-3`}>
      <div className="flex items-center gap-2">
        <h2 className="flex-1 font-display font-semibold">
          Historial · {sucursal.restaurante} · {sucursal.sucursal}
        </h2>
        <button
          className="rounded-lg border-2 border-ink px-2 py-1 text-xs font-semibold"
          onClick={onClose}
        >
          Cerrar
        </button>
      </div>
      {historial.isPending ? (
        <p className="text-sm text-ink/60">Cargando historial…</p>
      ) : (
        <ul className="divide-y divide-ink/10 text-xs">
          {(historial.data ?? []).map((p) => (
            <li key={p.id} className="flex flex-wrap gap-2 py-2">
              <span className="w-24 font-semibold">{p.fecha}</span>
              <span className="w-16">{p.origen}</span>
              <span className="w-28 font-semibold">{formatCLP(p.monto)}</span>
              <span className="text-ink/60">{p.nota || "Sin nota"}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Kpi({
  icon,
  label,
  value,
  tone = "bg-card",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className={`rounded-2xl border-2 border-ink p-4 shadow-pop ${tone}`}>
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-ink/60">
        {icon}
        {label}
      </p>
      <p className="mt-1 font-display text-2xl font-bold leading-none">{value}</p>
    </div>
  );
}

function exportarCsv(filas: PagoCalendario[], desde: string, hasta: string) {
  const encabezado = [
    "restaurante",
    "sucursal",
    "estado",
    "ultimo_dia",
    "dias_restantes",
    "ultimo_pago",
    "ultimo_pago_monto",
    "cobrado_periodo",
    "dias_pagados_periodo",
    "regalos_periodo",
    "pruebas_periodo",
    "cobrado_historico",
  ];
  const escape = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
  const filasCsv = filas.map((f) =>
    [
      f.restaurante,
      f.sucursal,
      etiquetaEstado(f.estado),
      f.ultimoDia ?? "",
      f.diasRestantes,
      f.ultimoPago ?? "",
      f.ultimoPagoMonto,
      f.cobradoPeriodo,
      f.diasPagadosPeriodo,
      f.regalosPeriodo,
      f.pruebasPeriodo,
      f.cobradoHistorico,
    ]
      .map(escape)
      .join(","),
  );
  const blob = new Blob([`\ufeff${encabezado.join(",")}\n${filasCsv.join("\n")}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `ingresos-saas-${desde}-${hasta}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}
