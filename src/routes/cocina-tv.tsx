import { esMando } from "@/lib/access";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  PRIORITY_LABEL,
  agoLabel,
  clockLabel,
  groupRounds,
  priorityStyle,
  type KitchenTicket,
} from "@/lib/pos-data";
import { getPosToken, setPosToken } from "@/lib/pos-session";
import { useAuth } from "@/lib/auth-context";
import { useCocina } from "@/modules/cocina/store";

type Station = "todas" | "cocina" | "barra";

const STATION_LABEL: Record<Station, string> = {
  todas: "Cocina y barra",
  cocina: "Cocina",
  barra: "Barra",
};

export const Route = createFileRoute("/cocina-tv")({
  ssr: false,
  // ?estacion=barra permite dejar una TV en barra y otra en cocina.
  validateSearch: (search: Record<string, unknown>): { estacion: Station } => {
    const raw = String(search["estacion"] ?? "todas");
    const estacion: Station = raw === "cocina" || raw === "barra" ? raw : "todas";
    return { estacion };
  },
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Pantalla de comandas · BJresto" },
      {
        name: "description",
        content:
          "Vista de sólo lectura para televisor: comandas activas de cocina con énfasis en los tiempos.",
      },
      { property: "og:title", content: "Cocina en pantalla · BJresto" },
      {
        property: "og:description",
        content: "Riel de comandas para TV: tiempos grandes, sin botones ni controles.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CocinaTvPage,
});

const order: Record<string, number> = {
  urgente: 0,
  alergia: 1,
  primero: 2,
  normal: 3,
  espera: 4,
};

function timeTone(ticket: KitchenTicket) {
  if (ticket.status === "listo") return "bg-lime text-lime-foreground";
  if (ticket.minutes >= 15) return "bg-coral text-coral-foreground";
  if (ticket.minutes >= 10) return "bg-butter";
  return "bg-canvas";
}

function CocinaTvPage() {
  const { estacion } = Route.useSearch();
  const navigate = useNavigate();
  const { session, loading: authLoading } = useAuth();
  const tickets = useCocina((s) => s.tickets);
  const loadPos = useCocina((s) => s.load);
  const posLoaded = useCocina((s) => s.loaded);
  const posLoading = useCocina((s) => s.loading);
  const posError = useCocina((s) => s.error);
  const subscribeLive = useCocina((s) => s.subscribeLive);
  const [now, setNow] = useState(() => new Date());
  // "revisando" → todavía no sabemos si esta ventana tiene turno.
  const [turno, setTurno] = useState<"revisando" | "con-turno" | "sin-turno">("revisando");
  // El administrador entra con correo/contraseña (sin PIN) y la base ya lo
  // acepta por `auth.uid()`, así que su sesión también abre la TV.
  const esAdmin = session?.kind === "admin" || esMando(session);

  // La TV se abre en ventana nueva y las tablas de comandas exigen el token
  // del turno: sin él la base responde 403 y la pantalla quedaba vacía sin
  // explicación. La pantalla de cocina pasa el token en el fragmento de la
  // URL (#t=…); acá lo adoptamos y lo borramos de la barra de direcciones.
  useEffect(() => {
    try {
      const hash = window.location.hash.replace(/^#/, "");
      if (hash) {
        const params = new URLSearchParams(hash);
        const token = params.get("t");
        if (token) {
          setPosToken(
            token,
            params.get("e") ?? new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
          );
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
      }
    } catch {
      /* sin acceso al hash seguimos con el token guardado, si lo hay */
    }
    // Mientras el contexto resuelve la sesión de admin no declaramos "sin
    // turno": si no, la TV mostraría el aviso y luego se corregiría sola.
    if (getPosToken()) {
      setTurno("con-turno");
      return;
    }
    if (authLoading) {
      setTurno("revisando");
      return;
    }
    setTurno(esAdmin ? "con-turno" : "sin-turno");
  }, [authLoading, esAdmin]);

  // Misma puerta que AppShell: un cliente que escribe /cocina-tv a mano y no
  // tiene ni turno ni sesión de personal vuelve a la carta pública.
  useEffect(() => {
    if (turno === "sin-turno" && !authLoading && !session) {
      void navigate({ to: "/carta", replace: true });
    }
  }, [turno, authLoading, session, navigate]);

  useEffect(() => {
    if (turno !== "con-turno") return;
    if (!posLoaded && !posLoading) void loadPos();
  }, [turno, posLoaded, posLoading, loadPos]);

  useEffect(() => {
    if (turno !== "con-turno") return;
    return subscribeLive();
  }, [turno, subscribeLive]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const visible = tickets
    .filter((t) => t.status !== "entregado")
    .filter((t) => estacion === "todas" || t.station === estacion)
    .sort((a, b) => (order[a.priority] ?? 3) - (order[b.priority] ?? 3) || b.minutes - a.minutes);

  if (turno === "sin-turno") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas p-6 text-ink">
        <div className="max-w-lg rounded-2xl border-2 border-ink bg-card p-8 text-center">
          <h1 className="font-display text-3xl font-black">Sin turno en esta pantalla</h1>
          <p className="mt-3 text-base text-ink/70">
            Esta TV no tiene un turno abierto, así que la base no le entrega las comandas. Abre la
            pantalla desde <strong>Cocina → TV</strong> en un equipo con turno iniciado, o ingresa
            aquí con tu PIN.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link
              to="/ingreso"
              className="rounded-lg border-2 border-ink bg-butter px-4 py-2 text-sm font-semibold"
            >
              Ingresar con PIN
            </Link>
            <button
              onClick={() => window.location.reload()}
              className="rounded-lg border-2 border-ink bg-card px-4 py-2 text-sm font-semibold"
            >
              Reintentar
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-canvas p-4 text-ink sm:p-6">
      <header className="mb-5 flex flex-col items-start justify-between gap-3 border-b-2 border-ink pb-3 sm:flex-row sm:items-end sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold sm:text-4xl">
            Comandas · {STATION_LABEL[estacion]}
          </h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(["todas", "cocina", "barra"] as const).map((s) => (
              <Link
                key={s}
                to="/cocina-tv"
                search={{ estacion: s }}
                className={`rounded-lg border-2 border-ink px-2.5 py-1 text-xs font-semibold ${
                  s === estacion ? "bg-ink text-canvas" : "bg-card"
                }`}
              >
                {STATION_LABEL[s]}
              </Link>
            ))}
          </div>
        </div>
        <div className="text-left sm:text-right">
          <p className="font-display text-3xl font-black tabular-nums sm:text-6xl">
            {now.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}
          </p>
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/50">
            {visible.length} activas
          </p>
        </div>
      </header>

      {posError ? (
        <p className="mb-4 rounded-2xl border-2 border-ink bg-coral px-4 py-3 text-base font-semibold text-coral-foreground">
          {posError}
        </p>
      ) : null}

      {visible.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-ink/40 p-16 text-center text-xl text-ink/50">
          {posLoading && !posLoaded
            ? "Cargando comandas…"
            : `Sin comandas pendientes en ${STATION_LABEL[estacion].toLowerCase()}`}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((ticket) => (
            <article key={ticket.id} className="rounded-2xl border-2 border-ink bg-card p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-display text-2xl font-black sm:text-3xl">
                    Mesa {ticket.tableCode}
                  </p>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/55">
                    {ticket.station} · enviada {clockLabel(ticket.createdAt)}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-xl border-2 border-ink px-3 py-1.5 text-center font-display text-2xl font-black tabular-nums sm:text-4xl ${timeTone(ticket)}`}
                >
                  {ticket.status === "listo"
                    ? "LISTO"
                    : `${String(ticket.minutes).padStart(2, "0")}′`}
                </span>
              </div>

              {ticket.priority && ticket.priority !== "normal" && (
                <p
                  className={`mb-3 rounded-xl border-2 border-ink px-3 py-1.5 text-sm font-black uppercase tracking-[0.14em] ${priorityStyle(ticket.priority)}`}
                >
                  {PRIORITY_LABEL[ticket.priority]}
                  {ticket.alertNote ? ` · ${ticket.alertNote}` : ""}
                </p>
              )}

              <div className="space-y-2">
                {groupRounds(ticket.lines, (l) => ({ sentAt: l.sentAt, addedAt: l.addedAt })).map(
                  (round, r) => (
                    <div
                      key={round.key}
                      className="rounded-xl border-2 border-ink/25 bg-canvas p-3"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-[0.12em] text-ink/55">
                        <span>
                          Ronda {r + 1} · {clockLabel(round.at)}
                        </span>
                        <span className="font-display text-base tabular-nums">
                          {agoLabel(round.at)}
                        </span>
                      </div>
                      {round.lines.map((line, i) => (
                        <div key={i} className="flex items-start justify-between gap-2 py-0.5">
                          <span className="min-w-0 flex-1 break-words text-lg font-semibold leading-snug">
                            {line.name}
                            {line.note ? (
                              <span className="block text-sm font-normal text-ink/60">
                                {line.note}
                              </span>
                            ) : null}
                          </span>
                          <span className="shrink-0 font-display text-lg font-black">
                            x{line.qty}
                          </span>
                        </div>
                      ))}
                    </div>
                  ),
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
