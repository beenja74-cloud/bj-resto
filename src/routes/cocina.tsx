import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Tv } from "lucide-react";
import { AppShell } from "@/components/pos/AppShell";
import { BusyButton } from "@/components/pos/Loaders";
import { SolicitudesAutoservicio } from "@/components/pos/SolicitudesAutoservicio";
import { OperationalNoticePanel } from "@/components/pos/OperationalNoticePanel";
import {
  PRIORITIES,
  PRIORITY_LABEL,
  agoLabel,
  clockLabel,
  groupRounds,
  minutesSince,
  priorityStyle,
  type KitchenTicket,
} from "@/lib/pos-data";
import { getPosSession } from "@/lib/pos-session";
import { liberarPendientes } from "@/lib/autoservicio";

import { useCocina } from "@/modules/cocina/store";

/**
 * La TV se abre en ventana nueva y las comandas exigen el token del turno.
 * Lo pasamos en el fragmento (`#`), que no viaja al servidor ni queda en los
 * registros; la pantalla de TV lo guarda y limpia la barra de direcciones.
 */
function tvHref(estacion: string) {
  const base = `/cocina-tv?estacion=${estacion}`;
  const session = getPosSession();
  if (!session) return base;
  return `${base}#t=${encodeURIComponent(session.token)}&e=${encodeURIComponent(session.expiresAt ?? "")}`;
}

export const Route = createFileRoute("/cocina")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
      { title: "Cocina KDS · BJresto" },
      {
        name: "description",
        content: "Riel de comandas de cocina y barra: tiempos, estados y entrega de cada ticket.",
      },
      { property: "og:title", content: "Cocina KDS · BJresto" },
      {
        property: "og:description",
        content: "Comandas clavadas en el riel; cada pieza cambia de estado hasta la entrega.",
      },
    ],
  }),
  component: CocinaPage,
});

const statusLabel: Record<KitchenTicket["status"], string> = {
  pendiente: "Pendiente",
  preparando: "En preparación",
  listo: "Entregar",
  entregado: "Entregado",
};

function badgeClass(ticket: KitchenTicket) {
  if (ticket.status === "listo") return "bg-lime text-lime-foreground";
  if (ticket.minutes >= 10) return "bg-coral text-coral-foreground";
  return "bg-butter";
}

function CocinaPage() {
  const { tickets, setTicketStatus, setTicketPriority } = useCocina();
  const [station, setStation] = useState<"todas" | "cocina" | "barra">("todas");
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  // Autoservicio: los pedidos del comensal que ya cumplieron su plazo salen
  // a cocina desde aquí, aunque el cliente haya cerrado el teléfono.
  useEffect(() => {
    let alive = true;
    const soltar = () => {
      if (alive) void liberarPendientes();
    };
    soltar();
    const id = setInterval(soltar, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  const order: Record<string, number> = {
    urgente: 0,
    alergia: 1,
    primero: 2,
    normal: 3,
    espera: 4,
  };
  const visible = tickets
    // Lo que el garzón ya entregó sale del riel de cocina.
    .filter((t) => t.status !== "entregado")
    .filter((t) => station === "todas" || t.station === station)
    .filter((t) => !onlyAlerts || (t.priority && t.priority !== "normal"))
    // Las comandas con alerta suben al principio del riel.
    .sort((a, b) => (order[a.priority] ?? 3) - (order[b.priority] ?? 3) || b.minutes - a.minutes);

  return (
    <AppShell view="cocina" title="Cocina · Riel de comandas">
      <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-8">
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-balance font-display text-xl font-semibold sm:text-2xl">
              Cocina · Riel de comandas
            </h2>
            <p className="text-pretty text-sm text-ink/60">
              Comandas clavadas en el riel; cada pieza cambia de estado.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {(["todas", "cocina", "barra"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStation(s)}
                className={`rounded-lg border-2 border-ink px-2.5 py-1.5 text-xs font-semibold capitalize sm:px-3 sm:text-sm ${
                  s === station ? "bg-ink text-canvas" : "bg-card"
                }`}
              >
                {s}
              </button>
            ))}
            <button
              onClick={() => setOnlyAlerts((v) => !v)}
              className={`rounded-lg border-2 border-ink px-2.5 py-1.5 text-xs font-semibold sm:px-3 sm:text-sm ${
                onlyAlerts ? "bg-coral text-coral-foreground" : "bg-card"
              }`}
            >
              Solo alertas
            </button>
            {/* Cada TV abre su propia estación: una en cocina, otra en barra. */}
            {(
              [
                { q: "todas", label: "TV Todo" },
                { q: "cocina", label: "TV Cocina" },
                { q: "barra", label: "TV Barra" },
              ] as const
            ).map((tv) => (
              <a
                key={tv.q}
                href={tvHref(tv.q)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-lg border-2 border-ink bg-butter px-2.5 py-1.5 text-xs font-semibold sm:px-3 sm:text-sm"
              >
                <Tv className="size-4 shrink-0" /> {tv.label}
              </a>
            ))}

            <span className="rounded-lg border-2 border-ink bg-lime/30 px-2.5 py-1.5 text-xs font-semibold sm:px-3 sm:text-sm">
              {visible.length} activas
            </span>
          </div>
        </div>

        {/* Pedidos que los clientes mandaron desde su mesa esperando el visto bueno. */}
        <div className="mb-5">
          <SolicitudesAutoservicio rol="cocina" quien="cocina" />
        </div>

        {visible.length === 0 ? (
          <p className="rounded-2xl border-2 border-dashed border-ink/40 p-10 text-center text-sm text-ink/50">
            No hay comandas en el riel.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
            {visible.map((ticket) => (
              <div key={ticket.id} className="pop-lg rounded-2xl border-2 border-ink bg-card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
                    {statusLabel[ticket.status]} · {ticket.station}
                  </span>
                  <span
                    className={`rounded-full border-2 border-ink px-2.5 py-0.5 text-xs font-bold ${badgeClass(ticket)}`}
                  >
                    {ticket.status === "listo"
                      ? "Listo"
                      : `${String(ticket.minutes).padStart(2, "0")} min`}
                  </span>
                </div>
                {ticket.priority && ticket.priority !== "normal" && (
                  <div
                    className={`mb-3 rounded-xl border-2 border-ink px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] ${priorityStyle(ticket.priority)}`}
                  >
                    {PRIORITY_LABEL[ticket.priority]}
                    {ticket.alertNote ? ` · ${ticket.alertNote}` : ""}
                  </div>
                )}
                <div className="space-y-2 rounded-xl border-2 border-ink bg-canvas p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 break-words font-display text-sm font-bold">
                      Mesa {ticket.tableCode}
                    </p>
                    <span className="min-w-0 break-words text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/50">
                      Enviada {clockLabel(ticket.createdAt)}
                    </span>
                  </div>
                  {/* Garzón responsable: a quién avisar cuando el plato está listo. */}
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/55">
                    Garzón: {ticket.waiterName ?? "sin asignar"}
                  </p>

                  {groupRounds(ticket.lines, (l) => ({ sentAt: l.sentAt, addedAt: l.addedAt })).map(
                    (round, r, all) => (
                      <div
                        key={round.key}
                        className="space-y-1.5 rounded-lg border-2 border-ink/25 bg-card/60 p-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-ink/55">
                          <span>
                            Ronda {r + 1} · {clockLabel(round.at)}
                          </span>
                          <span className={minutesSince(round.at) >= 10 ? "text-coral" : ""}>
                            {agoLabel(round.at)}
                          </span>
                        </div>
                        {r > 0 && all[r - 1]?.at && round.at && (
                          <p className="text-[10px] text-ink/45">
                            +{minutesSince(all[r - 1]!.at) - minutesSince(round.at)} min después de
                            la ronda {r}
                          </p>
                        )}
                        {round.lines.map((line, i) => (
                          <div key={i} className="flex items-start justify-between gap-2">
                            <span className="min-w-0 flex-1 break-words text-sm">
                              {line.name}
                              {line.note ? ` · ${line.note}` : ""}
                              {line.priority && line.priority !== "normal" && (
                                <span
                                  className={`ml-2 rounded-full border-2 border-ink px-2 py-0.5 text-[10px] font-bold uppercase ${priorityStyle(line.priority)}`}
                                >
                                  {PRIORITY_LABEL[line.priority]}
                                </span>
                              )}
                              <span className="block text-[10px] text-ink/50">
                                Pedido {clockLabel(line.addedAt ?? round.at)} · en cocina{" "}
                                {agoLabel(line.sentAt ?? round.at)}
                              </span>
                            </span>
                            <span className="shrink-0 text-xs font-semibold">x{line.qty}</span>
                          </div>
                        ))}
                      </div>
                    ),
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {PRIORITIES.map((p) => (
                    <BusyButton
                      key={p.key}
                      busyLabel="…"
                      onClick={() => setTicketPriority(ticket.id, p.key)}
                      className={`rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold ${
                        (ticket.priority ?? "normal") === p.key ? p.cls : "bg-canvas"
                      }`}
                    >
                      {p.short}
                    </BusyButton>
                  ))}
                </div>
                {/* La entrega la confirma el garzón desde su panel: cocina sólo
                    marca inicio y listo, y ve aquí si ya salió a la mesa. */}
                {ticket.status === "listo" ? (
                  <div className="pop mt-3 w-full rounded-xl border-2 border-ink bg-coral/40 py-2.5 text-center text-sm font-semibold">
                    Esperando al garzón · {ticket.waiterName ?? "sin asignar"}
                  </div>
                ) : (
                  <BusyButton
                    busyLabel={ticket.status === "pendiente" ? "Iniciando…" : "Marcando…"}
                    onClick={() =>
                      setTicketStatus(
                        ticket.id,
                        ticket.status === "pendiente" ? "preparando" : "listo",
                      )
                    }
                    className="pop mt-3 w-full rounded-xl border-2 border-ink bg-lime py-2.5 text-sm font-semibold text-lime-foreground"
                  >
                    {ticket.status === "pendiente" ? "Iniciar" : "Listo"}
                  </BusyButton>
                )}
              </div>
            ))}
          </div>
        )}

        <OperationalNoticePanel />
      </div>
    </AppShell>
  );
}
