import { useEffect, useState } from "react";
import { CalendarDays, Clock3 } from "lucide-react";
import { sucursalSlug } from "@/lib/sucursal";
import { fetchWeeklySchedule, type StaffShift } from "@/lib/staff-features";

function shiftDate(shift: StaffShift) {
  const monday = new Date(`${shift.week_start}T12:00:00`);
  monday.setDate(monday.getDate() + ((shift.weekday + 6) % 7));
  return monday;
}
function shiftEnd(shift: StaffShift) {
  const end = shiftDate(shift);
  end.setHours(Number(shift.ends_at.slice(0, 2)), Number(shift.ends_at.slice(3, 5)), 0, 0);
  return end.getTime();
}

export function StaffScheduleCard({ staffId }: { staffId: string }) {
  const slug = sucursalSlug() ?? "";
  const [shifts, setShifts] = useState<StaffShift[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let mounted = true;
    if (!slug || !staffId) return;
    const load = () =>
      fetchWeeklySchedule(slug).then((res) => {
        if (mounted)
          setShifts(
            res.turnos
              .filter((s) => s.staff_id === staffId)
              .filter((s) => shiftEnd(s) >= Date.now())
              .sort(
                (a, b) =>
                  shiftDate(a).getTime() - shiftDate(b).getTime() ||
                  a.starts_at.localeCompare(b.starts_at),
              )
              .slice(0, 10),
          );
      });
    void load().catch((e: unknown) => {
      if (mounted) setError(e instanceof Error ? e.message : "No se pudo consultar el calendario.");
    });
    const id = window.setInterval(() => {
      void load().catch(() => undefined);
    }, 60_000);
    return () => {
      mounted = false;
      window.clearInterval(id);
    };
  }, [slug, staffId]);
  return (
    <section
      className="mb-5 rounded-2xl border-2 border-ink bg-card p-4"
      aria-labelledby="mis-turnos-title"
    >
      <div className="mb-3 flex items-center gap-2">
        <CalendarDays className="size-5" aria-hidden />
        <h2 id="mis-turnos-title" className="font-display text-lg font-bold">
          Mis próximos turnos
        </h2>
      </div>
      {error ? (
        <p role="status" className="text-sm text-ink/60">
          {error}
        </p>
      ) : shifts.length === 0 ? (
        <p className="text-sm text-ink/60">
          Todavía no tienes turnos asignados para las próximas semanas.
        </p>
      ) : (
        <ul className="space-y-2">
          {shifts.map((s) => (
            <li key={s.id} className="flex items-center gap-3 rounded-xl bg-canvas px-3 py-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-lime/30">
                <CalendarDays className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block capitalize">
                  {shiftDate(s).toLocaleDateString("es-CL", {
                    weekday: "long",
                    day: "2-digit",
                    month: "short",
                  })}
                </strong>
                <span className="flex items-center gap-1 text-sm text-ink/65">
                  <Clock3 className="size-3.5" aria-hidden />
                  {s.starts_at.slice(0, 5)}–{s.ends_at.slice(0, 5)}
                </span>
                {s.note && <span className="block truncate text-xs text-ink/55">{s.note}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
