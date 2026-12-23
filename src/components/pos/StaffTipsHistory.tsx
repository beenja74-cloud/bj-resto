import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarRange, Coins, Save } from "lucide-react";
import { formatCLP } from "@/lib/pos-data";
import { sucursalSlug } from "@/lib/sucursal";
import {
  getTipSettings,
  loadTipHistory,
  saveTipSettings,
  type TipSettings,
} from "@/lib/staff-features";
import { useAdministracion } from "@/modules/administracion/store";

const field = "min-h-11 w-full rounded-xl border-2 border-ink/25 bg-canvas px-3 py-2 text-sm";
const button =
  "min-h-11 rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold disabled:opacity-50";
function isoDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function shiftDay(value: string, days: number) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return isoDay(date);
}
function currentPeriod(settings: TipSettings) {
  const today = isoDay(new Date());
  if (settings.payout_period === "diario") return { from: today, to: today };
  const diff = Math.floor(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${settings.fortnight_anchor}T00:00:00Z`)) /
      86_400_000,
  );
  if (diff < 0) return { from: shiftDay(today, -14), to: today };
  const start = shiftDay(settings.fortnight_anchor, Math.floor(diff / 15) * 15);
  const end = shiftDay(start, 14);
  return { from: start, to: end > today ? today : end };
}

export function StaffTipsHistory({ isAdmin, staffId }: { isAdmin: boolean; staffId: string }) {
  const slug = sucursalSlug() ?? "";
  const client = useQueryClient();
  const staff = useAdministracion((s) => s.staff).filter((person) => person.role === "garzon");
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [selectedStaff, setSelectedStaff] = useState(isAdmin ? "todos" : staffId);
  const [settingsForm, setSettingsForm] = useState<TipSettings>({
    payout_period: "quincenal",
    fortnight_anchor: "2026-01-05",
  });
  const settings = useQuery({
    queryKey: ["staff-tip-settings", slug],
    queryFn: () => getTipSettings(slug),
    enabled: !!slug,
    retry: false,
  });
  useEffect(() => {
    if (settings.data) {
      setSettingsForm(settings.data);
      setRange((existing) => existing ?? currentPeriod(settings.data));
    }
  }, [settings.data]);
  const history = useQuery({
    queryKey: ["staff-tip-history", slug, range?.from, range?.to, selectedStaff],
    queryFn: () =>
      loadTipHistory(
        slug,
        range!.from,
        range!.to,
        isAdmin ? (selectedStaff === "todos" ? undefined : selectedStaff) : staffId,
      ),
    enabled: !!slug && !!range && range.from <= range.to,
    retry: false,
  });
  const saveSettings = useMutation({
    mutationFn: () => saveTipSettings(slug, settingsForm),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["staff-tip-settings", slug] });
    },
  });
  const rows = history.data ?? [];
  const total = rows.reduce((sum, row) => sum + row.tip, 0);

  return (
    <section
      className="mb-6 space-y-4 rounded-2xl border-2 border-ink bg-card p-4 sm:p-5"
      aria-labelledby="tips-history-title"
    >
      <header className="flex flex-wrap items-center gap-2">
        <CalendarRange className="size-5" aria-hidden />
        <div>
          <h2 id="tips-history-title" className="font-display text-lg font-bold">
            Historial de propinas
          </h2>
          <p className="text-sm text-ink/60">
            Consulta el detalle de tus pagos o revisa a cada integrante del equipo.
          </p>
        </div>
      </header>
      {settings.isPending ? (
        <p className="text-sm text-ink/60" role="status">
          Cargando período configurado…
        </p>
      ) : settings.error ? (
        <p className="text-sm text-ink/60" role="status">
          No se pudo cargar la configuración de período; puedes seleccionar las fechas manualmente.
        </p>
      ) : (
        <p className="text-sm text-ink/60">
          Período habitual:{" "}
          <strong>{settings.data?.payout_period === "diario" ? "diario" : "cada 15 días"}</strong>.
        </p>
      )}
      {isAdmin && (
        <form
          className="grid gap-3 rounded-xl bg-canvas p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            saveSettings.mutate();
          }}
        >
          <label className="text-xs font-semibold">
            Entrega de propinas
            <select
              className={`${field} mt-1`}
              value={settingsForm.payout_period}
              onChange={(event) =>
                setSettingsForm((s) => ({
                  ...s,
                  payout_period: event.target.value as TipSettings["payout_period"],
                }))
              }
            >
              <option value="diario">Diaria</option>
              <option value="quincenal">Cada 15 días</option>
            </select>
          </label>
          <label className="text-xs font-semibold">
            Inicio del ciclo de 15 días
            <input
              className={`${field} mt-1`}
              type="date"
              value={settingsForm.fortnight_anchor}
              onChange={(event) =>
                setSettingsForm((s) => ({ ...s, fortnight_anchor: event.target.value }))
              }
              disabled={settingsForm.payout_period !== "quincenal"}
              required
            />
          </label>
          <button
            className={button}
            disabled={saveSettings.isPending || !settingsForm.fortnight_anchor}
          >
            <Save className="mr-1 inline size-4" aria-hidden />
            {saveSettings.isPending ? "Guardando…" : "Guardar período"}
          </button>
          {saveSettings.error && (
            <p className="text-sm text-destructive sm:col-span-3" role="alert">
              {saveSettings.error.message}
            </p>
          )}
          {saveSettings.isSuccess && (
            <p className="text-sm text-ink/70 sm:col-span-3" role="status">
              Período actualizado para esta sucursal.
            </p>
          )}
        </form>
      )}
      <form
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const from = String(data.get("from"));
          const to = String(data.get("to"));
          if (from && to && from <= to) setRange({ from, to });
        }}
      >
        {isAdmin && (
          <label className="text-xs font-semibold">
            Garzón
            <select
              className={`${field} mt-1`}
              value={selectedStaff}
              onChange={(event) => setSelectedStaff(event.target.value)}
            >
              <option value="todos">Todo el equipo</option>
              {staff.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-xs font-semibold">
          Desde
          <input
            name="from"
            className={`${field} mt-1`}
            type="date"
            defaultValue={range?.from}
            key={`from-${range?.from}`}
            required
          />
        </label>
        <label className="text-xs font-semibold">
          Hasta
          <input
            name="to"
            className={`${field} mt-1`}
            type="date"
            defaultValue={range?.to}
            key={`to-${range?.to}`}
            required
          />
        </label>
        <button className={`${button} bg-ink text-canvas`}>
          <CalendarRange className="mr-1 inline size-4" aria-hidden />
          Consultar historial
        </button>
      </form>
      {range && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-butter/30 px-3 py-2">
          <span className="text-sm">
            {range.from} — {range.to}
            {isAdmin && selectedStaff !== "todos"
              ? ` · ${staff.find((person) => person.id === selectedStaff)?.name ?? "Garzón"}`
              : ""}
          </span>
          <span className="inline-flex items-center gap-1 font-display font-bold tabular-nums">
            <Coins className="size-4" aria-hidden />
            {formatCLP(total)}
          </span>
        </div>
      )}
      {history.isPending && (
        <p className="text-sm text-ink/60" role="status">
          Consultando pagos…
        </p>
      )}
      {history.error && (
        <p className="text-sm text-destructive" role="alert">
          No se pudo consultar el historial. Revisa el rango y vuelve a intentar.
        </p>
      )}
      {!history.isPending && !history.error && rows.length === 0 && (
        <p className="rounded-xl bg-canvas p-4 text-sm text-ink/60">
          No hay propinas registradas en ese rango.
        </p>
      )}
      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li
              key={row.id}
              className="grid gap-1 rounded-xl border border-ink/15 bg-canvas p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <span className="min-w-0">
                <strong className="block">
                  {new Date(row.created_at).toLocaleString("es-CL", {
                    weekday: "short",
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  · Mesa {row.table_code || "—"}
                </strong>
                <span className="block truncate text-xs text-ink/60">
                  {row.waiter_name} · Ticket {row.ticket || "—"} · {row.method || "Pago"}
                </span>
              </span>
              <span className="text-sm sm:text-right">
                <span className="block text-ink/60">Cuenta {formatCLP(row.amount)}</span>
                <strong className="font-display tabular-nums">Propina {formatCLP(row.tip)}</strong>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
