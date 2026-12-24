import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarDays, Info, Music2, RefreshCw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { getLocalAgenda, requestLocalReservation } from "@/lib/local-agenda.functions";
import { localFlyerPublicUrl } from "@/lib/local-flyers";
import { agendaGroups, agendaTypeLabels, reservationSchema } from "@/lib/local-agenda";

const button =
  "rounded-xl border-2 border-ink bg-card px-4 py-2 text-sm font-bold disabled:opacity-50";
const field = "mt-0.5 w-full rounded-lg border-2 border-ink/30 bg-canvas p-1.5 text-xs";

export function LocalAgenda({ slug, compact = false }: { slug: string; compact?: boolean }) {
  const read = useServerFn(getLocalAgenda);
  const agenda = useQuery({
    queryKey: ["local-agenda", slug],
    queryFn: () => read({ data: { slug } }),
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [open, setOpen] = useState(false);
  const content = (
    <div className="space-y-4">
      {agenda.isPending ? (
        <AgendaSkeleton />
      ) : agenda.data?.available ? (
        <>
          {agenda.data.eventos.length === 0 && (
            <div role="status" className="flex gap-3 rounded-2xl border-2 border-ink bg-sky/20 p-4">
              <Info className="mt-0.5 size-5 shrink-0" />
              <div>
                <strong className="font-display">Agenda tranquila por ahora</strong>
                <p className="mt-1 text-sm leading-relaxed text-ink/65">
                  Todavía no hay eventos publicados. La carta sigue disponible para que puedas
                  planificar tu visita.
                </p>
              </div>
            </div>
          )}
          {Object.entries(agendaGroups(agenda.data.eventos)).map(([day, events]) => (
            <section key={day} className="space-y-3">
              <h3 className="font-display text-lg font-bold capitalize">{day}</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {events.map((event) => (
                  <article
                    key={event.id}
                    className="min-w-0 space-y-2 rounded-2xl border-2 border-ink bg-card p-4"
                  >
                    {event.flyer_imagen && (
                      <img
                        src={localFlyerPublicUrl(event.flyer_imagen)}
                        alt={`Flyer de ${event.titulo}`}
                        loading="lazy"
                        decoding="async"
                        className="max-h-[32rem] w-full rounded-xl border border-ink/10 bg-canvas object-contain"
                      />
                    )}
                    <span className="inline-flex items-center gap-1 rounded-full bg-butter px-2 py-1 text-xs font-bold">
                      <Music2 className="size-3" />
                      {agendaTypeLabels[event.tipo]}
                    </span>
                    <h4 className="break-words font-display text-xl font-bold">{event.titulo}</h4>
                    <p className="text-xs text-ink/60">
                      {new Date(event.inicio).toLocaleTimeString("es-CL", {
                        timeZone: "America/Santiago",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      · horario del local
                    </p>
                    <p className="whitespace-pre-wrap break-words text-sm text-ink/70">
                      {event.descripcion}
                    </p>
                    {event.flyer && (
                      <a
                        className="inline-block text-sm font-bold text-coral underline"
                        href={event.flyer}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Ver flyer / detalles ↗
                      </a>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
          <ReservationForm slug={slug} />
        </>
      ) : (
        <div role="alert" className="flex gap-3 rounded-2xl border-2 border-ink bg-coral/15 p-4">
          <RefreshCw className="mt-0.5 size-5 shrink-0 text-coral" />
          <div>
            <strong className="font-display">La agenda no está disponible</strong>
            <p className="mt-1 text-sm leading-relaxed text-ink/65">
              {agenda.data?.error ?? "No pudimos cargar los eventos."} Puedes consultar directamente
              con el local.
            </p>
          </div>
        </div>
      )}
    </div>
  );
  if (compact)
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink bg-butter px-4 py-3">
        <p className="text-xs font-semibold">
          Eventos, promociones y menú del día · sin salir de tu pedido
        </p>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <button className={button}>
              <CalendarDays className="mr-1 inline size-4" />
              Agenda y reservas
            </button>
          </DialogTrigger>
          <DialogContent className="max-h-[92dvh] overflow-y-auto p-4 sm:max-w-2xl sm:p-5">
            <DialogTitle>Agenda y reservas del local</DialogTitle>
            <DialogDescription>
              Tu carta y tu pedido permanecen abiertos detrás de esta ventana.
            </DialogDescription>
            {content}
          </DialogContent>
        </Dialog>
      </div>
    );
  return (
    <section id="agenda-local" className="mx-auto max-w-6xl space-y-5 px-5 pb-16 sm:px-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-coral">Vive el local</p>
        <h2 className="mt-2 font-display text-3xl font-bold">Agenda, promociones y reservas</h2>
      </div>
      {content}
    </section>
  );
}

function AgendaSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Cargando agenda">
      <div className="h-6 w-36 animate-pulse rounded bg-ink/10" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-32 animate-pulse rounded-2xl bg-ink/10" />
        <div className="h-32 animate-pulse rounded-2xl bg-ink/10" />
      </div>
      <span className="sr-only">Cargando agenda…</span>
    </div>
  );
}

function ReservationForm({ slug }: { slug: string }) {
  const send = useServerFn(requestLocalReservation);
  const [error, setError] = useState("");
  const [requestId, setRequestId] = useState<string | null>(null);
  const mutation = useMutation({ mutationFn: send });
  if (mutation.data?.ok)
    return (
      <div role="status" className="rounded-xl border-2 border-ink bg-lime p-4">
        <strong>Solicitud recibida</strong>
        <p className="mt-1 text-sm">
          Tu reserva queda pendiente. El local debe confirmarla; todavía no tienes una mesa
          asegurada.
        </p>
      </div>
    );
  return (
    <form
      className="space-y-2.5 rounded-2xl border-2 border-ink bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const rawDate = String(form.get("fecha") ?? "");
        const date = new Date(rawDate);
        const id = requestId ?? crypto.randomUUID();
        setRequestId(id);
        const parsed = reservationSchema.safeParse({
          slug,
          requestId: id,
          nombre: form.get("nombre"),
          telefono: form.get("telefono"),
          email: form.get("email"),
          fecha: Number.isNaN(date.getTime()) ? "" : date.toISOString(),
          personas: Number(form.get("personas")),
          notas: form.get("notas"),
          consentimiento: form.get("consentimiento") === "on",
        });
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? "Revisa los datos.");
          return;
        }
        setError("");
        mutation.mutate({ data: parsed.data });
      }}
    >
      <h3 className="font-display text-lg font-bold">Solicitar reserva</h3>
      <p className="text-xs leading-relaxed text-ink/60">
        El local revisará tu solicitud y te contactará. No se confirma automáticamente.
      </p>
      <p className="text-xs leading-relaxed text-ink/70">
        <strong>+18:</strong> BDM Lounge es un espacio para mayores de 18 años. El local puede
        solicitar validación de edad al ingresar.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs">
          Nombre
          <input
            name="nombre"
            required
            minLength={2}
            maxLength={100}
            autoComplete="name"
            className={field}
          />
        </label>
        <label className="text-xs">
          Teléfono
          <input
            name="telefono"
            type="tel"
            required
            maxLength={30}
            autoComplete="tel"
            className={field}
          />
        </label>
        <label className="text-xs">
          Correo (opcional)
          <input name="email" type="email" maxLength={255} autoComplete="email" className={field} />
        </label>
        <label className="text-xs">
          Personas
          <input
            name="personas"
            type="number"
            min={1}
            max={50}
            defaultValue={2}
            required
            className={field}
          />
        </label>
        <label className="text-xs">
          Fecha y hora
          <input name="fecha" type="datetime-local" required className={field} />
          <span className="text-xs text-ink/60">Usa la hora de tu dispositivo.</span>
        </label>
      </div>
      <label className="block text-xs">
        Comentarios
        <textarea name="notas" maxLength={1000} rows={2} className={field} />
      </label>
      <label className="flex items-start gap-2 text-xs">
        <input name="consentimiento" type="checkbox" required className="mt-0.5" />
        <span>
          Autorizo al local a usar mis datos para gestionar y contactarme por esta reserva, no para
          publicidad. Consulta la{" "}
          <a href="/privacidad" target="_blank" rel="noreferrer" className="underline">
            Política de privacidad
          </a>
          .
        </span>
      </label>
      {(error || mutation.data?.error || mutation.isError) && (
        <p role="alert" className="text-sm text-coral">
          {error || mutation.data?.error || "No pudimos enviar la solicitud. Intenta nuevamente."}
        </p>
      )}
      <button
        disabled={mutation.isPending}
        className={`${button} px-3 py-1.5 text-xs bg-ink text-canvas`}
      >
        {mutation.isPending ? "Enviando…" : "Enviar solicitud de reserva"}
      </button>
    </form>
  );
}
