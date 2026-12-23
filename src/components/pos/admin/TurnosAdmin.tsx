import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Copy, Plus, Trash2 } from "lucide-react";
import { useAdministracion } from "@/modules/administracion/store";
import { sucursalSlug } from "@/lib/sucursal";
import {
  addWeeks,
  fetchWeeklySchedule,
  formatWeek,
  mondayOf,
  repeatWeeklySchedule,
  saveWeeklyShift,
  deleteWeeklyShift,
  type StaffShift,
} from "@/lib/staff-features";

const field = "min-h-11 w-full rounded-xl border-2 border-ink/25 bg-canvas px-3 py-2 text-sm";
const button =
  "min-h-11 rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold active:translate-y-px";
const weekdays = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const timeText = (value: string) => value.slice(0, 5);

export function TurnosAdmin() {
  const slug = sucursalSlug() ?? "";
  const staff = useAdministracion((s) => s.staff).filter((s) => s.role === "garzon");
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  const [turnos, setTurnos] = useState<StaffShift[]>([]);
  const [staffId, setStaffId] = useState("");
  const [day, setDay] = useState("1");
  const [start, setStart] = useState("12:00");
  const [end, setEnd] = useState("20:00");
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<StaffShift | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const refresh = useCallback(async () => {
    if (!slug) return;
    try {
      const result = await fetchWeeklySchedule(slug);
      setTurnos(result.turnos.filter((t) => t.week_start === week));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar los turnos.");
    }
  }, [slug, week]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const byDay = useMemo(
    () =>
      weekdays.map((label, weekday) => ({
        label,
        weekday,
        slots: turnos
          .filter((x) => x.weekday === weekday)
          .sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
      })),
    [turnos],
  );
  const act = async (run: () => Promise<unknown>, message: string): Promise<boolean> => {
    setBusy(true);
    setError("");
    setOk("");
    try {
      await run();
      setOk(message);
      await refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar el cambio.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  if (!slug)
    return (
      <p className="rounded-2xl border-2 border-ink bg-card p-4 text-sm">
        Selecciona una sucursal para administrar los turnos.
      </p>
    );
  const prev = addWeeks(week, -1);
  const next = addWeeks(week, 1);
  return (
    <section className="space-y-4" aria-labelledby="turnos-title">
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="turnos-title" className="font-display text-2xl font-bold">
            Turnos del equipo
          </h2>
          <p className="text-sm text-ink/60">
            Plan semanal por garzón. Puedes ajustar cualquier asignación o copiar una semana
            completa.
          </p>
        </div>
        <button className={button} onClick={() => setWeek(prev)} aria-label="Semana anterior">
          ‹
        </button>
        <span className="min-w-32 text-center text-sm font-semibold">
          Semana del {formatWeek(week)}
        </span>
        <button className={button} onClick={() => setWeek(next)} aria-label="Semana siguiente">
          ›
        </button>
      </header>

      <form
        className="grid gap-3 rounded-2xl border-2 border-ink bg-card p-4 sm:grid-cols-2 xl:grid-cols-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!staffId) {
            setError("Selecciona un garzón activo.");
            return;
          }
          void act(
            () =>
              saveWeeklyShift(slug, {
                staff_id: staffId,
                week_start: week,
                weekday: Number(day),
                starts_at: start,
                ends_at: end,
                note,
              }),
            editing ? "Turno actualizado." : "Turno guardado.",
          ).then((saved) => {
            if (saved) setEditing(null);
          });
        }}
      >
        <label className="text-xs font-semibold sm:col-span-2 xl:col-span-2">
          Garzón
          <select
            className={`${field} mt-1`}
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
            required
            disabled={!!editing}
          >
            <option value="">Elegir persona</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold">
          Día
          <select
            className={`${field} mt-1`}
            value={day}
            onChange={(e) => setDay(e.target.value)}
            disabled={!!editing}
          >
            {weekdays.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold">
          Desde
          <input
            className={`${field} mt-1`}
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            required
          />
        </label>
        <label className="text-xs font-semibold">
          Hasta
          <input
            className={`${field} mt-1`}
            type="time"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            required
          />
        </label>
        <label className="text-xs font-semibold xl:col-span-1">
          Nota
          <input
            className={`${field} mt-1`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={240}
            placeholder="Opcional"
          />
        </label>
        <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-6">
          <button className={`${button} bg-ink text-canvas`} disabled={busy}>
            <Plus className="mr-1 inline size-4" />
            {editing ? "Guardar edición" : "Asignar turno"}
          </button>
          {editing && (
            <button
              type="button"
              className={button}
              disabled={busy}
              onClick={() => setEditing(null)}
            >
              Cancelar edición
            </button>
          )}
          <button
            type="button"
            className={button}
            disabled={busy || turnos.length === 0}
            onClick={() =>
              void act(
                () => repeatWeeklySchedule(slug, prev, week),
                `Semana copiada (${formatWeek(prev)} → ${formatWeek(week)}).`,
              )
            }
          >
            <Copy className="mr-1 inline size-4" />
            Repetir semana anterior
          </button>
          <button
            type="button"
            className={button}
            disabled={busy}
            onClick={() =>
              void act(
                () => repeatWeeklySchedule(slug, week, next),
                `Semana copiada a ${formatWeek(next)}.`,
              )
            }
          >
            <Copy className="mr-1 inline size-4" />
            Copiar esta a la siguiente
          </button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive sm:col-span-2 xl:col-span-6">
            {error}
          </p>
        )}
        {ok && (
          <p role="status" className="text-sm text-ink/70 sm:col-span-2 xl:col-span-6">
            {ok}
          </p>
        )}
      </form>

      <div className="space-y-3">
        {byDay.map(({ label, weekday, slots }) => (
          <section key={weekday} className="rounded-2xl border-2 border-ink bg-card p-4">
            <h3 className="mb-3 flex items-center gap-2 font-display font-semibold">
              <CalendarDays className="size-4" aria-hidden />
              {label}
              <span className="text-xs font-normal text-ink/50">{slots.length} turno(s)</span>
            </h3>
            {slots.length === 0 ? (
              <p className="text-sm text-ink/50">Sin asignaciones.</p>
            ) : (
              <ul className="space-y-2">
                {slots.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-ink/15 p-3"
                  >
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate">{s.staff_name}</strong>
                      <span className="text-sm tabular-nums">
                        {timeText(s.starts_at)}–{timeText(s.ends_at)}
                      </span>
                      {s.note && <span className="ml-2 text-xs text-ink/60">{s.note}</span>}
                    </span>
                    <button
                      className={button}
                      disabled={busy}
                      onClick={() => {
                        setEditing(s);
                        setStaffId(s.staff_id);
                        setDay(String(s.weekday));
                        setStart(timeText(s.starts_at));
                        setEnd(timeText(s.ends_at));
                        setNote(s.note);
                        setError("");
                        setOk("");
                      }}
                    >
                      Editar
                    </button>
                    <button
                      className={`${button} px-3`}
                      aria-label={`Eliminar turno de ${s.staff_name}`}
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`¿Eliminar el turno de ${s.staff_name} el ${label}?`))
                          void act(() => deleteWeeklyShift(slug, s.id), "Turno eliminado.");
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </section>
  );
}
