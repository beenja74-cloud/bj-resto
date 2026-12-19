import { useQuery } from "@tanstack/react-query";
import { CalendarDays, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { formatCLP } from "@/lib/pos-data";
import { saasClientesMetricas } from "@/lib/fidelidad";
import { saasAgendaClientes } from "@/lib/operational-notices";

const card = "rounded-2xl border-2 border-ink bg-card p-4";

export function ClientesSaasPanel() {
  const query = useQuery({
    queryKey: ["saas", "clientes", "metricas"],
    staleTime: 60_000,
    queryFn: saasClientesMetricas,
  });
  const agenda = useQuery({
    queryKey: ["saas", "agenda-clientes"],
    staleTime: 30_000,
    queryFn: saasAgendaClientes,
  });
  const rows = query.data ?? [];
  const total = rows.reduce(
    (acc, row) => ({
      clientes: acc.clientes + row.clientes,
      fidelidad: acc.fidelidad + row.conFidelidad,
      concursos: acc.concursos + row.enConcursos,
      visitas: acc.visitas + row.visitas,
      gasto: acc.gasto + row.gastoTotal,
      solicitudes: acc.solicitudes + row.solicitudesPendientes,
    }),
    { clientes: 0, fidelidad: 0, concursos: 0, visitas: 0, gasto: 0, solicitudes: 0 },
  );

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-2`}>
        <p className="flex items-center gap-2 font-display font-semibold">
          <ShieldCheck className="size-4" aria-hidden /> Clientes y privacidad
        </p>
        <p className="text-xs text-ink/65">
          Vista exclusiva del equipo SaaS. Se muestran métricas agregadas por sucursal para tomar
          decisiones; no se muestran nombres, teléfonos, correos ni consumos individuales.
        </p>
      </section>

      {query.isPending ? (
        <p className="text-sm text-ink/60">Calculando métricas…</p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed border-ink px-4 py-6 text-center text-sm text-ink/60">
          No hay métricas disponibles o la migración de privacidad aún no está aplicada.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Kpi label="Clientes" value={total.clientes} />
            <Kpi label="Fidelidad" value={total.fidelidad} />
            <Kpi label="Concursos" value={total.concursos} />
            <Kpi label="Visitas" value={total.visitas} />
            <Kpi label="Gasto registrado" value={formatCLP(total.gasto)} />
            <Kpi label="Solicitudes" value={total.solicitudes} />
          </div>
          <section className={`${card} overflow-x-auto`}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display font-semibold">Comparativo por sucursal</h2>
              <button
                className="rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs font-semibold"
                onClick={() => void query.refetch()}
              >
                <RefreshCw className="mr-1 inline size-3.5" aria-hidden /> Actualizar
              </button>
            </div>
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b-2 border-ink text-[10px] uppercase tracking-wide text-ink/50">
                  <th className="px-2 py-2">Sucursal</th>
                  <th className="px-2 py-2">Clientes</th>
                  <th className="px-2 py-2">Fidelidad</th>
                  <th className="px-2 py-2">Concursos</th>
                  <th className="px-2 py-2">Visitas</th>
                  <th className="px-2 py-2">Gasto</th>
                  <th className="px-2 py-2">Privacidad</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.sucursalId} className="border-b border-ink/10">
                    <td className="px-2 py-2 font-semibold">{row.sucursal}</td>
                    <td className="px-2 py-2">{row.clientes}</td>
                    <td className="px-2 py-2">{row.conFidelidad}</td>
                    <td className="px-2 py-2">{row.enConcursos}</td>
                    <td className="px-2 py-2">{row.visitas}</td>
                    <td className="px-2 py-2">{formatCLP(row.gastoTotal)}</td>
                    <td className="px-2 py-2">{row.solicitudesPendientes} pendientes</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className={`${card} overflow-x-auto`} aria-labelledby="agenda-saas-clientes">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2
                  id="agenda-saas-clientes"
                  className="flex items-center gap-2 font-display font-semibold"
                >
                  <CalendarDays className="size-4" aria-hidden /> Agenda de clientes
                </h2>
                <p className="text-xs text-ink/60">
                  Reservas detalladas de las sucursales que administras.
                </p>
              </div>
              <button
                className="rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs font-semibold"
                onClick={() => void agenda.refetch()}
              >
                Actualizar
              </button>
            </div>
            {agenda.data?.length ? (
              <table className="w-full min-w-[900px] text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-ink text-[10px] uppercase tracking-wide text-ink/50">
                    <th className="px-2 py-2">Fecha</th>
                    <th className="px-2 py-2">Sucursal</th>
                    <th className="px-2 py-2">Cliente</th>
                    <th className="px-2 py-2">Contacto</th>
                    <th className="px-2 py-2">Detalle</th>
                    <th className="px-2 py-2">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {agenda.data.map((booking) => (
                    <tr key={booking.id} className="border-b border-ink/10 align-top">
                      <td className="px-2 py-2 whitespace-nowrap">
                        {new Date(booking.fecha).toLocaleString("es-CL")}
                      </td>
                      <td className="px-2 py-2 font-semibold">{booking.sucursal}</td>
                      <td className="px-2 py-2">
                        {booking.nombre}
                        <span className="block text-ink/55">{booking.personas} personas</span>
                      </td>
                      <td className="px-2 py-2">
                        {booking.telefono}
                        <span className="block">{booking.email}</span>
                      </td>
                      <td className="max-w-xs whitespace-pre-wrap px-2 py-2">
                        {booking.notas || "—"}
                      </td>
                      <td className="px-2 py-2 font-semibold">{booking.estado}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-ink/60">No hay reservas detalladas disponibles.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border-2 border-ink bg-canvas px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/45">{label}</p>
      <p className="mt-1 flex items-center gap-1 font-display text-lg font-semibold">
        {label === "Clientes" && <Users className="size-4" aria-hidden />}
        {value}
      </p>
    </div>
  );
}
