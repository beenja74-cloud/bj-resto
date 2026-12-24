import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell, Check } from "lucide-react";
import { sucursalSlug } from "@/lib/sucursal";
import { agendaEventSchema, agendaTypeLabels, type AgendaEvent } from "@/lib/local-agenda";
import { deleteLocalFlyer, localFlyerPublicUrl, uploadLocalFlyer } from "@/lib/local-flyers";
import {
  listLocalManagement,
  saveLocalEvent,
  setReservationStatus,
} from "@/lib/local-agenda-admin";
import { fetchReservationAlerts, markReservationAlertRead } from "@/lib/staff-features";
const field = "mt-1 w-full rounded-lg border-2 border-ink/30 bg-canvas p-2 text-sm";
const btn =
  "rounded-lg border-2 border-ink bg-card px-3 py-2 text-xs font-bold disabled:opacity-50";
function inputDate(value: string) {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function AgendaAdmin() {
  const slug = sucursalSlug() ?? "";
  const client = useQueryClient();
  const [edit, setEdit] = useState<AgendaEvent | null>(null);
  const [error, setError] = useState("");
  const [flyerImagen, setFlyerImagen] = useState("");
  const [errorFlyer, setErrorFlyer] = useState("");
  const [subiendoFlyer, setSubiendoFlyer] = useState(false);
  const query = useQuery({
    queryKey: ["admin", "local-agenda", slug],
    queryFn: () => listLocalManagement(slug),
    enabled: !!slug,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const alerts = useQuery({
    queryKey: ["admin", "reservation-alerts", slug],
    queryFn: () => fetchReservationAlerts(slug),
    enabled: !!slug,
    retry: false,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
  const readAlert = useMutation({
    mutationFn: (id: string) => markReservationAlertRead(slug, id),
    onSuccess: () => client.invalidateQueries({ queryKey: ["admin", "reservation-alerts", slug] }),
  });
  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["admin", "local-agenda", slug] }),
      client.invalidateQueries({ queryKey: ["local-agenda", slug] }),
    ]);
  }
  const save = useMutation({
    mutationFn: ({
      event,
    }: {
      event: Parameters<typeof saveLocalEvent>[1];
      previousFlyer?: string;
    }) => saveLocalEvent(slug, event),
    onSuccess: async (_result, { event, previousFlyer }) => {
      if (previousFlyer && previousFlyer !== event.flyer_imagen) {
        await deleteLocalFlyer(previousFlyer).catch(() => undefined);
      }
      setEdit(null);
      setFlyerImagen("");
      await refresh();
    },
  });
  const status = useMutation({
    mutationFn: ({
      id,
      estado,
    }: {
      id: string;
      estado: "confirmada" | "rechazada" | "cancelada";
    }) => setReservationStatus(slug, id, estado),
    onSuccess: refresh,
  });
  if (!slug) return <p>Selecciona tu local antes de administrar la agenda.</p>;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Agenda y reservas</h2>
          <p className="text-sm text-ink/60">Promociones, DJs, eventos y comidas del local.</p>
        </div>
        <Link to="/restaurante/$sucursal" params={{ sucursal: slug }} className={btn}>
          Ver página del local
        </Link>
        <button className={btn} onClick={() => void refresh()}>
          Actualizar
        </button>
      </div>
      <section
        className="rounded-2xl border-2 border-ink bg-butter/30 p-4"
        aria-labelledby="alertas-reserva-titulo"
      >
        <div className="mb-3 flex items-center gap-2">
          <Bell className="size-4" aria-hidden />
          <h3 id="alertas-reserva-titulo" className="font-display text-lg font-bold">
            Avisos de nuevas reservas
          </h3>
          <span className="ml-auto rounded-full border border-ink/20 bg-card px-2.5 py-1 text-xs font-bold">
            {alerts.data?.no_leidas ?? "…"} pendientes
          </span>
        </div>
        {alerts.error && (
          <p role="status" className="text-sm text-ink/60">
            No se pudieron actualizar los avisos. Se reintentará automáticamente.
          </p>
        )}
        {!alerts.error && alerts.data && alerts.data.no_leidas === 0 && (
          <p className="text-sm text-ink/60">
            Estás al día. Una solicitud nueva aparecerá aquí automáticamente.
          </p>
        )}
        <ul className="space-y-2">
          {alerts.data?.alertas
            .filter((a) => !a.leida_at)
            .map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-ink/15 bg-card p-3"
              >
                <span className="min-w-0 flex-1">
                  <strong>{a.nombre}</strong>
                  <span className="ml-2 text-sm text-ink/65">
                    {a.personas} personas · {new Date(a.fecha).toLocaleString("es-CL")}
                  </span>
                  <span className="block text-xs text-ink/60">
                    Recibida {new Date(a.created_at).toLocaleString("es-CL")}
                  </span>
                </span>
                <a className={btn} href={`#reserva-${a.reserva_id}`}>
                  Ver reserva
                </a>
                <button
                  className={btn}
                  disabled={readAlert.isPending}
                  onClick={() => readAlert.mutate(a.id)}
                >
                  <Check className="mr-1 inline size-4" aria-hidden />
                  Leída
                </button>
              </li>
            ))}
        </ul>
      </section>
      {query.isPending && <p role="status">Cargando agenda y solicitudes…</p>}
      {query.error && (
        <p role="alert" className="rounded-xl border-2 border-ink bg-butter p-4 text-sm">
          {query.error.message} No se mostrarán guardados ficticios.
        </p>
      )}
      {!query.data ? null : (
        <>
          <form
            key={edit?.id ?? `nuevo-${save.isSuccess}`}
            className="space-y-3 rounded-2xl border-2 border-ink bg-card p-4"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const iso = (name: string) => {
                const date = new Date(String(form.get(name)));
                return Number.isNaN(date.getTime()) ? "" : date.toISOString();
              };
              const parsed = agendaEventSchema.safeParse({
                ...(edit ? { id: edit.id } : {}),
                titulo: form.get("titulo"),
                tipo: form.get("tipo"),
                descripcion: form.get("descripcion"),
                inicio: iso("inicio"),
                fin: iso("fin"),
                flyer: form.get("flyer"),
                flyer_imagen: form.get("flyer_imagen"),
                publicado: form.get("publicado") === "on",
              });
              if (!parsed.success) {
                setError(parsed.error.issues[0]?.message ?? "Revisa el evento.");
                return;
              }
              setError("");
              save.mutate({
                event: parsed.data,
                ...(edit ? { previousFlyer: edit.flyer_imagen } : {}),
              });
            }}
          >
            <h3 className="font-bold">{edit ? "Editar publicación" : "Nueva publicación"}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                Título
                <input
                  name="titulo"
                  required
                  minLength={2}
                  maxLength={120}
                  defaultValue={edit?.titulo}
                  className={field}
                />
              </label>
              <label className="text-sm">
                Tipo
                <select name="tipo" defaultValue={edit?.tipo ?? "evento"} className={field}>
                  {Object.entries(agendaTypeLabels).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                Inicio
                <input
                  name="inicio"
                  type="datetime-local"
                  required
                  defaultValue={edit ? inputDate(edit.inicio) : ""}
                  className={field}
                />
              </label>
              <label className="text-sm">
                Término
                <input
                  name="fin"
                  type="datetime-local"
                  required
                  defaultValue={edit ? inputDate(edit.fin) : ""}
                  className={field}
                />
              </label>
            </div>
            <p className="text-xs text-ink/60">
              Las fechas usan la hora de este dispositivo; la agenda pública muestra el horario de
              Chile.
            </p>
            <label className="block text-sm">
              Descripción y condiciones
              <textarea
                name="descripcion"
                rows={3}
                maxLength={1500}
                defaultValue={edit?.descripcion}
                className={field}
              />
            </label>
            <label className="block text-sm">
              Enlace al flyer o detalles (https://)
              <input
                name="flyer"
                type="url"
                maxLength={2048}
                defaultValue={edit?.flyer}
                className={field}
              />
            </label>
            <div className="space-y-2 rounded-xl border border-ink/15 bg-canvas/60 p-3">
              <label className="block text-sm font-semibold">
                Imagen del flyer (JPG, PNG o WebP · hasta 5 MB)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className={`${field} file:mr-3 file:rounded-md file:border-0 file:bg-butter file:px-2 file:py-1`}
                  disabled={subiendoFlyer || save.isPending}
                  onChange={async (event) => {
                    const fileInput = event.currentTarget;
                    const file = fileInput.files?.[0];
                    if (!file) return;
                    const anterior = flyerImagen;
                    setErrorFlyer("");
                    setSubiendoFlyer(true);
                    try {
                      const path = await uploadLocalFlyer(slug, file);
                      setFlyerImagen(path);
                      if (anterior && anterior !== edit?.flyer_imagen) {
                        await deleteLocalFlyer(anterior).catch(() => undefined);
                      }
                    } catch (uploadError) {
                      setErrorFlyer(
                        uploadError instanceof Error
                          ? uploadError.message
                          : "No se pudo cargar la imagen.",
                      );
                    } finally {
                      setSubiendoFlyer(false);
                      fileInput.value = "";
                    }
                  }}
                />
              </label>
              <input type="hidden" name="flyer_imagen" value={flyerImagen} />
              {subiendoFlyer && (
                <p role="status" className="text-xs">
                  Subiendo imagen…
                </p>
              )}
              {errorFlyer && (
                <p role="alert" className="text-xs text-coral">
                  {errorFlyer}
                </p>
              )}
              {flyerImagen && (
                <figure className="space-y-2">
                  <img
                    src={localFlyerPublicUrl(flyerImagen)}
                    alt={`Vista previa del flyer de ${edit?.titulo ?? "este evento"}`}
                    loading="lazy"
                    decoding="async"
                    className="max-h-80 w-full max-w-xs rounded-lg border border-ink/15 bg-card object-contain"
                  />
                  <button
                    type="button"
                    className={btn}
                    disabled={save.isPending || subiendoFlyer}
                    onClick={() => {
                      const actual = flyerImagen;
                      setFlyerImagen("");
                      if (actual !== edit?.flyer_imagen) {
                        void deleteLocalFlyer(actual).catch(() => undefined);
                      }
                    }}
                  >
                    Quitar imagen
                  </button>
                </figure>
              )}
            </div>
            <label className="flex gap-2 text-sm">
              <input name="publicado" type="checkbox" defaultChecked={edit?.publicado ?? false} />
              Publicar en la página y la carta del local
            </label>
            {(error || save.error) && (
              <p role="alert" className="text-sm text-coral">
                {error || save.error?.message}
              </p>
            )}
            <div className="flex gap-2">
              <button
                className={`${btn} bg-ink text-canvas`}
                disabled={save.isPending || subiendoFlyer}
              >
                {save.isPending
                  ? "Guardando…"
                  : subiendoFlyer
                    ? "Subiendo flyer…"
                    : "Guardar publicación"}
              </button>
              {edit && (
                <button
                  type="button"
                  className={btn}
                  onClick={() => {
                    if (flyerImagen && flyerImagen !== edit.flyer_imagen) {
                      void deleteLocalFlyer(flyerImagen).catch(() => undefined);
                    }
                    setFlyerImagen("");
                    setErrorFlyer("");
                    setEdit(null);
                  }}
                >
                  Cancelar edición
                </button>
              )}
            </div>
          </form>
          <section className="space-y-3">
            <h3 className="font-display text-xl font-bold">Publicaciones del local</h3>
            {query.data.eventos.length === 0 && (
              <p className="text-sm text-ink/60">
                Todavía no hay publicaciones. Puedes guardar borradores antes de publicarlos.
              </p>
            )}
            {query.data.eventos.map((event) => (
              <article
                key={event.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-ink p-3"
              >
                {event.flyer_imagen && (
                  <img
                    src={localFlyerPublicUrl(event.flyer_imagen)}
                    alt={`Flyer de ${event.titulo}`}
                    loading="lazy"
                    decoding="async"
                    className="size-14 shrink-0 rounded-lg border border-ink/15 object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <strong className="break-words">{event.titulo}</strong>
                  <p className="text-xs">
                    {agendaTypeLabels[event.tipo]} · {event.publicado ? "Publicado" : "Borrador"} ·{" "}
                    {new Date(event.inicio).toLocaleString("es-CL")}
                  </p>
                </div>
                <button
                  className={btn}
                  onClick={() => {
                    setEdit(event);
                    setFlyerImagen(event.flyer_imagen);
                    setError("");
                    setErrorFlyer("");
                  }}
                >
                  Editar
                </button>
                <button
                  className={btn}
                  disabled={save.isPending}
                  onClick={() => save.mutate({ event: { ...event, publicado: !event.publicado } })}
                >
                  {event.publicado ? "Ocultar" : "Publicar"}
                </button>
              </article>
            ))}
          </section>
          <section className="space-y-3">
            <h3 className="font-display text-xl font-bold">Solicitudes de reserva</h3>
            <p className="text-sm text-ink/60">
              Aviso interno activo; el correo es opcional y sólo se habilita con configuración
              segura del equipo BJresto.
            </p>
            {status.error && <p role="alert">{status.error.message}</p>}
            {query.data.reservas.length === 0 && (
              <p className="text-sm">No hay solicitudes todavía.</p>
            )}
            {query.data.reservas.map((r) => (
              <article
                id={`reserva-${r.id}`}
                key={r.id}
                className="space-y-2 rounded-xl border-2 border-ink bg-card p-4"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>
                    {r.nombre} · {r.personas} personas
                  </strong>
                  <span className="rounded-full bg-butter px-2 text-xs font-bold">{r.estado}</span>
                </div>
                <p className="text-sm">
                  {new Date(r.fecha).toLocaleString("es-CL")} · {r.telefono}
                </p>
                <p className="break-words text-sm">{r.email}</p>
                <p className="whitespace-pre-wrap break-words text-sm">{r.notas}</p>
                {r.estado === "pendiente" && (
                  <div className="flex gap-2">
                    <button
                      className={`${btn} bg-lime`}
                      disabled={status.isPending}
                      onClick={() => status.mutate({ id: r.id, estado: "confirmada" })}
                    >
                      Confirmar reserva
                    </button>
                    <button
                      className={btn}
                      disabled={status.isPending}
                      onClick={() => status.mutate({ id: r.id, estado: "rechazada" })}
                    >
                      Rechazar solicitud
                    </button>
                  </div>
                )}
                {r.estado === "confirmada" && (
                  <button
                    className={btn}
                    disabled={status.isPending}
                    onClick={() => status.mutate({ id: r.id, estado: "cancelada" })}
                  >
                    Cancelar reserva
                  </button>
                )}
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
