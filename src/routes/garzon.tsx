import { esMando } from "@/lib/access";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/pos/AppShell";
import { AutoservicioPorCobrar } from "@/components/pos/AutoservicioPorCobrar";
import { StaffScheduleCard } from "@/components/pos/StaffScheduleCard";
import { StaffTipsHistory } from "@/components/pos/StaffTipsHistory";
import { CookingLoader } from "@/components/pos/Loaders";
import { useAuth } from "@/lib/auth-context";
import { formatCLP, metricsByWaiter, tipsByDay, type WaiterMetrics } from "@/lib/pos-data";
import { useAdministracion } from "@/modules/administracion/store";
import { useCocina } from "@/modules/cocina/store";
import { usePedidos } from "@/modules/pedidos/store";
import { useCaja } from "@/modules/caja/store";
import { useGarzonaje } from "@/modules/garzonaje/store";

export const Route = createFileRoute("/garzon")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
      { title: "Panel del garzón · Propinas y tiempos · BJresto" },
      {
        name: "description",
        content:
          "Propinas del día e historial de 15 días, mesas atendidas y tiempos promedio de servicio de cada garzón.",
      },
      { property: "og:title", content: "Panel del garzón · BJresto" },
      {
        property: "og:description",
        content:
          "Revisa tus propinas del turno, tu historial de 15 días y tus métricas de atención.",
      },
    ],
  }),
  component: GarzonPage,
});

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="pop rounded-2xl border-2 border-ink bg-card p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold">{value}</p>
      {hint && <p className="text-[11px] text-ink/50">{hint}</p>}
    </div>
  );
}

function MetricsRow({ m }: { m: WaiterMetrics }) {
  return (
    <div className="grid min-w-[720px] grid-cols-12 items-center gap-2 border-b border-ink/15 px-4 py-3 text-sm">
      <span className="col-span-3 font-semibold">{m.name}</span>
      <span className="col-span-1 text-center">{m.mesas}</span>
      <span className="col-span-2 text-right">{formatCLP(m.ventas)}</span>
      <span className="col-span-2 text-right font-display font-bold">{formatCLP(m.propinas)}</span>
      <span className="col-span-1 text-center">{m.propinaPorcentaje}%</span>
      <span className="col-span-2 text-center">
        {m.minutosPromedio !== null ? `${m.minutosPromedio} min` : "—"}
        {m.minutosMaximo !== null && (
          <span className="ml-1 text-[11px] text-ink/50">(máx {m.minutosMaximo})</span>
        )}
      </span>
      <span className="col-span-1 text-right">{formatCLP(m.ticketPromedio)}</span>
    </div>
  );
}

function GarzonPage() {
  const { session } = useAuth();
  const history = useCaja((s) => s.history);
  const historyLoading = useCaja((s) => s.historyLoading);
  const loadHistory = useCaja((s) => s.loadHistory);
  const staff = useAdministracion((s) => s.staff);
  const tables = useGarzonaje((s) => s.tables);
  const orders = usePedidos((s) => s.orders);
  const tickets = useCocina((s) => s.tickets);
  const payments = useCaja((s) => s.payments);
  const staffStats = useCaja((s) => s.staffStats);
  const loadStaffStats = useCaja((s) => s.loadStaffStats);
  const [scope, setScope] = useState<"mias" | "equipo">("mias");

  useEffect(() => {
    void loadHistory(15);
    void loadStaffStats(15);
    // Las propinas del turno deben verse al instante: además del realtime del
    // store, este panel se pone al día cada 10 s y al volver a la pestaña.
    const tick = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      void loadHistory(15);
      void loadStaffStats(15);
    };
    const timer = window.setInterval(tick, 10000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [loadHistory, loadStaffStats]);

  const isAdmin = esMando(session);
  const myId = session?.id ?? "";

  // Los cobros recién hechos llegan primero en `payments` (carga en vivo del
  // salón): se mezclan con el historial para que "Propinas de hoy" suba al
  // instante, sin esperar la próxima consulta del historial.
  const records = useMemo(() => {
    const seen = new Set(history.map((r) => r.id));
    const live = payments
      .filter((p) => !seen.has(p.id) && p.createdAt)
      .map((p) => ({
        id: p.id,
        ticket: p.ticket,
        tableCode: p.tableCode,
        method: p.method,
        amount: p.amount,
        tip: p.tip ?? 0,
        guests: p.guests ?? 0,
        serviceMinutes: null,
        waiterId: p.waiterId ?? null,
        waiterName: p.waiterName ?? null,
        cashierId: p.cashierId ?? null,
        createdAt: p.createdAt as string,
      }));
    return [...live, ...history];
  }, [history, payments]);

  const mine = useMemo(() => records.filter((r) => r.waiterId === myId), [records, myId]);
  const scoped = scope === "mias" || !isAdmin ? mine : records;
  const days = useMemo(() => tipsByDay(scoped, 15), [scoped]);
  const today = days[days.length - 1];
  const total15 = days.reduce((s, d) => s + d.tips, 0);
  const maxTip = Math.max(1, ...days.map((d) => d.tips));
  // Métricas del servidor (staff_stats); el cálculo local queda de respaldo
  // mientras carga o si la función RPC no está disponible.
  const localMetrics = useMemo(() => metricsByWaiter(records, staff), [records, staff]);
  const teamMetrics = staffStats ?? localMetrics;
  const myMetrics = teamMetrics.find((m) => m.waiterId === myId);
  const misMesas = tables.filter((t) => t.waiterId === myId && t.status !== "libre");

  // Entregas: sólo las comandas de las mesas que atiende este garzón (el
  // administrador ve todas). Rojo = falta entregar, verde = ya entregada.
  const misTickets = useMemo(() => {
    const misMesasIds = new Set(tables.filter((t) => t.waiterId === myId).map((t) => t.code));
    const míos = tickets.filter(
      (t) => t.waiterId === myId || misMesasIds.has(t.tableCode) || !t.waiterId,
    );
    return isAdmin ? tickets : míos;
  }, [tickets, tables, myId, isAdmin]);
  const porEntregar = misTickets.filter((t) => t.status !== "entregado").length;

  return (
    <AppShell view="propinas" title="Panel del garzón">
      <AutoservicioPorCobrar titulo="Mesas de autoservicio por cobrar" />
      <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-6">
        <div className="pop mb-5 rounded-2xl border-2 border-ink bg-butter/40 p-4 sm:p-5">
          <p className="font-display text-lg font-semibold sm:text-2xl">
            {session?.name ?? "Tu panel"}
          </p>
          <p className="mt-1 text-sm text-ink/70">Resumen de tus propinas y mesas del turno.</p>
          <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
            {misMesas.length} mesa(s) activas a tu cargo
            {porEntregar > 0 && ` · ${porEntregar} comanda(s) por entregar`}
          </p>
        </div>

        {!isAdmin && <StaffScheduleCard staffId={myId} />}
        <StaffTipsHistory isAdmin={isAdmin} staffId={myId} />

        {isAdmin && (
          <div className="mb-4 flex gap-2 text-xs font-semibold">
            {(["mias", "equipo"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                className={`rounded-lg border-2 border-ink px-3 py-1.5 ${scope === s ? "bg-ink text-canvas" : "bg-card"}`}
              >
                {s === "mias" ? "Mis propinas" : "Todo el equipo"}
              </button>
            ))}
          </div>
        )}

        {historyLoading && history.length === 0 ? (
          <CookingLoader label="Contando las propinas del turno" />
        ) : (
          <>
            <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Stat
                label="Propinas de hoy"
                value={formatCLP(today?.tips ?? 0)}
                hint={`${today?.mesas ?? 0} mesa(s) cobradas hoy`}
              />
              <Stat
                label="Últimos 15 días"
                value={formatCLP(total15)}
                hint="Acumulado del período"
              />
              <Stat
                label="Tiempo promedio de mesa"
                value={myMetrics?.minutosPromedio ? `${myMetrics.minutosPromedio} min` : "—"}
                hint={
                  myMetrics?.minutosMinimo
                    ? `Mín ${myMetrics.minutosMinimo} · Máx ${myMetrics.minutosMaximo} min`
                    : "Aún sin cobros registrados"
                }
              />
              <Stat
                label="Ticket promedio"
                value={formatCLP(myMetrics?.ticketPromedio ?? 0)}
                hint={`${myMetrics?.mesas ?? 0} mesas · ${myMetrics?.propinaPorcentaje ?? 0}% propina`}
              />
            </div>

            <div className="pop-lg mb-6 rounded-2xl border-2 border-ink bg-card p-4 sm:p-5">
              <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
                Historial de propinas · 15 días
              </p>
              <div className="flex h-40 items-end gap-1.5 overflow-x-auto">
                {days.map((d) => (
                  <div key={d.key} className="flex min-w-[38px] flex-1 flex-col items-center gap-1">
                    <span className="text-[9px] font-semibold text-ink/50">
                      {d.tips > 0 ? formatCLP(d.tips) : ""}
                    </span>
                    <div
                      className="w-full rounded-t-lg border-2 border-ink bg-lime transition-all duration-500"
                      style={{ height: `${Math.max(4, (d.tips / maxTip) * 100)}%` }}
                      title={`${d.label}: ${formatCLP(d.tips)}`}
                    />
                    <span className="text-[9px] capitalize text-ink/50">{d.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mb-6 space-y-2 sm:hidden">
              {(isAdmin ? teamMetrics : teamMetrics.filter((m) => m.waiterId === myId)).map((m) => (
                <article key={m.waiterId} className="rounded-2xl border-2 border-ink bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <strong className="min-w-0 truncate">{m.name}</strong>
                    <span className="shrink-0 rounded-full bg-lime/30 px-2 py-1 text-xs font-semibold">
                      {m.mesas} mesas
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    <span className="text-ink/60">
                      Ventas<strong className="block text-ink">{formatCLP(m.ventas)}</strong>
                    </span>
                    <span className="text-ink/60">
                      Propinas
                      <strong className="block font-display text-lg text-ink">
                        {formatCLP(m.propinas)}
                      </strong>
                    </span>
                    <span className="text-ink/60">
                      Propina<strong className="block text-ink">{m.propinaPorcentaje}%</strong>
                    </span>
                    <span className="text-ink/60">
                      Tiempo mesa
                      <strong className="block text-ink">
                        {m.minutosPromedio !== null ? `${m.minutosPromedio} min` : "—"}
                      </strong>
                    </span>
                  </div>
                </article>
              ))}
              {teamMetrics.length === 0 && (
                <p className="rounded-xl border border-ink/15 bg-card p-4 text-center text-sm text-ink/60">
                  Todavía no hay cobros en los últimos 15 días.
                </p>
              )}
            </div>
            <div className="pop-lg mb-6 hidden overflow-x-auto rounded-2xl border-2 border-ink bg-card sm:block">
              <div className="grid min-w-[720px] grid-cols-12 gap-2 border-b-2 border-ink px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                <span className="col-span-3">Garzón</span>
                <span className="col-span-1 text-center">Mesas</span>
                <span className="col-span-2 text-right">Ventas</span>
                <span className="col-span-2 text-right">Propinas</span>
                <span className="col-span-1 text-center">%</span>
                <span className="col-span-2 text-center">Tiempo mesa</span>
                <span className="col-span-1 text-right">Ticket</span>
              </div>
              {(isAdmin ? teamMetrics : teamMetrics.filter((m) => m.waiterId === myId)).map((m) => (
                <MetricsRow key={m.waiterId} m={m} />
              ))}
              {teamMetrics.length === 0 && (
                <p className="p-6 text-center text-sm text-ink/50">
                  Todavía no hay cobros en los últimos 15 días.
                </p>
              )}
            </div>

            <ul className="mb-6 space-y-2 sm:hidden">
              {scoped.slice(0, 40).map((r) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-xl border-2 border-ink bg-card p-3"
                >
                  <span className="min-w-0">
                    <strong className="block">
                      Mesa {r.tableCode || "—"} · {formatCLP(r.tip)}
                    </strong>
                    <span className="block truncate text-xs text-ink/60">
                      {new Date(r.createdAt).toLocaleString("es-CL", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      · Ticket {r.ticket || "—"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-ink/60">
                    Cuenta<strong className="block text-sm text-ink">{formatCLP(r.amount)}</strong>
                  </span>
                </li>
              ))}
              {scoped.length === 0 && (
                <li className="rounded-xl border border-ink/15 bg-card p-4 text-center text-sm text-ink/60">
                  Sin cobros registrados en el período.
                </li>
              )}
            </ul>
            <div className="pop-lg hidden overflow-x-auto rounded-2xl border-2 border-ink bg-card sm:block">
              <div className="grid min-w-[600px] grid-cols-12 gap-2 border-b-2 border-ink px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                <span className="col-span-3">Fecha</span>
                <span className="col-span-2">Mesa</span>
                <span className="col-span-3">Ticket</span>
                <span className="col-span-2 text-right">Cuenta</span>
                <span className="col-span-2 text-right">Propina</span>
              </div>
              {scoped.slice(0, 40).map((r) => (
                <div
                  key={r.id}
                  className="grid min-w-[600px] grid-cols-12 items-center gap-2 border-b border-ink/15 px-4 py-2.5 text-sm"
                >
                  <span className="col-span-3 text-ink/60">
                    {new Date(r.createdAt).toLocaleString("es-CL", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span className="col-span-2 font-semibold">{r.tableCode}</span>
                  <span className="col-span-3 text-ink/60">{r.ticket}</span>
                  <span className="col-span-2 text-right">{formatCLP(r.amount)}</span>
                  <span className="col-span-2 text-right font-display font-bold">
                    {formatCLP(r.tip)}
                  </span>
                </div>
              ))}
              {scoped.length === 0 && (
                <p className="p-6 text-center text-sm text-ink/50">
                  Sin cobros registrados en el período.
                </p>
              )}
            </div>
            {orders.length > 0 && (
              <p className="mt-4 text-[11px] text-ink/50">
                Las propinas se suman automáticamente al cobrar cada mesa asignada a ti.
              </p>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
