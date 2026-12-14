import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { getPosToken } from "@/lib/pos-session";

const shiftSchema = z.object({
  id: z.string().uuid(),
  week_start: z.string(),
  weekday: z.number().int().min(0).max(6),
  starts_at: z.string(),
  ends_at: z.string(),
  note: z.string(),
  staff_id: z.string().uuid(),
  staff_name: z.string(),
});
export type StaffShift = z.infer<typeof shiftSchema>;
export type TipRecord = {
  id: string;
  ticket: string;
  table_code: string;
  method: string;
  amount: number;
  tip: number;
  waiter_id: string;
  waiter_name: string;
  created_at: string;
};
export type TipSettings = { payout_period: "diario" | "quincenal"; fortnight_anchor: string };
export type ReservationAlert = {
  id: string;
  reserva_id: string;
  created_at: string;
  leida_at: string | null;
  nombre: string;
  telefono: string;
  email: string;
  fecha: string;
  personas: number;
  notas: string;
  estado: "pendiente" | "confirmada" | "rechazada";
};

async function call(name: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, args);
  if (error)
    throw new Error(
      error.message.includes("PGRST202")
        ? "La función aún no está habilitada; actualiza la base de datos."
        : "No se pudo completar. Comprueba tus permisos y conexión.",
    );
  return data as unknown;
}
const context = (slug: string) => ({ p_slug: slug, p_token: getPosToken() });

export async function fetchWeeklySchedule(slug: string) {
  const raw = z
    .object({ turnos: z.array(shiftSchema), jefatura: z.boolean() })
    .parse(await call("staff_weekly_schedule", context(slug)));
  return raw;
}
export async function saveWeeklyShift(slug: string, value: Omit<StaffShift, "id" | "staff_name">) {
  return call("staff_weekly_shift_save", {
    ...context(slug),
    p_staff_id: value.staff_id,
    p_week_start: value.week_start,
    p_weekday: value.weekday,
    p_starts_at: value.starts_at,
    p_ends_at: value.ends_at,
    p_note: value.note,
  });
}
export async function deleteWeeklyShift(slug: string, id: string) {
  return call("staff_weekly_shift_delete", { ...context(slug), p_shift_id: id });
}
export async function repeatWeeklySchedule(slug: string, from: string, to: string) {
  return call("staff_weekly_shift_repeat", { ...context(slug), p_from: from, p_to: to });
}
export async function getTipSettings(slug: string) {
  return z
    .object({ payout_period: z.enum(["diario", "quincenal"]), fortnight_anchor: z.string() })
    .parse(await call("staff_tip_settings_get", context(slug))) as TipSettings;
}
export async function saveTipSettings(slug: string, settings: TipSettings) {
  return call("staff_tip_settings_save", {
    ...context(slug),
    p_period: settings.payout_period,
    p_anchor: settings.fortnight_anchor,
  });
}
export async function loadTipHistory(slug: string, from: string, to: string, staffId?: string) {
  const data = await call("staff_tips_history", {
    ...context(slug),
    p_from: from,
    p_to: to,
    p_staff_id: staffId ?? null,
  });
  return z
    .array(
      z.object({
        id: z.string().uuid(),
        ticket: z.string(),
        table_code: z.string(),
        method: z.string(),
        amount: z.number(),
        tip: z.number(),
        waiter_id: z.string().uuid(),
        waiter_name: z.string(),
        created_at: z.string(),
      }),
    )
    .parse(data) as TipRecord[];
}
export async function fetchReservationAlerts(slug: string) {
  return z
    .object({
      alertas: z.array(
        z.object({
          id: z.string().uuid(),
          reserva_id: z.string().uuid(),
          created_at: z.string(),
          leida_at: z.string().nullable(),
          nombre: z.string(),
          telefono: z.string(),
          email: z.string(),
          fecha: z.string(),
          personas: z.number(),
          notas: z.string(),
          estado: z.enum(["pendiente", "confirmada", "rechazada"]),
        }),
      ),
      no_leidas: z.number(),
    })
    .parse(await call("local_reservation_alerts", context(slug))) as {
    alertas: ReservationAlert[];
    no_leidas: number;
  };
}
export async function markReservationAlertRead(slug: string, id: string) {
  return call("local_reservation_alert_read", { ...context(slug), p_alert_id: id });
}

export function mondayOf(date: Date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function addWeeks(iso: string, count: number) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + 7 * count);
  return d.toISOString().slice(0, 10);
}
export function formatWeek(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("es-CL", {
    day: "2-digit",
    month: "short",
  });
}
