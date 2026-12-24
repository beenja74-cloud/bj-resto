import { supabase } from "@/integrations/supabase/client";
import {
  agendaEventSchema,
  localSlugSchema,
  type AgendaInput,
  type AgendaEvent,
  type ReservationRow,
} from "./local-agenda";
import { z } from "zod";

async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, args);
  if (error)
    throw new Error(
      error.code === "PGRST202"
        ? "Falta habilitar la actualización de agenda y flyers en la base del local."
        : "No se pudo completar la acción. Revisa tus permisos y conexión.",
    );
  return data as unknown;
}

export async function listLocalManagement(slug: string) {
  const data = await rpc("local_agenda_admin", { p_slug: localSlugSchema.parse(slug) });
  return z
    .object({
      eventos: z.array(agendaEventSchema.and(z.object({ id: z.string().uuid() }))),
      reservas: z.array(
        z.object({
          id: z.string().uuid(),
          nombre: z.string(),
          telefono: z.string(),
          email: z.string(),
          fecha: z.string(),
          personas: z.number(),
          notas: z.string(),
          estado: z.enum(["pendiente", "confirmada", "rechazada", "cancelada"]),
          created_at: z.string(),
        }),
      ),
    })
    .parse(data) as { eventos: AgendaEvent[]; reservas: ReservationRow[] };
}
export async function saveLocalEvent(slug: string, input: AgendaInput) {
  return rpc("local_evento_guardar_flyer", {
    p_slug: localSlugSchema.parse(slug),
    p_evento: agendaEventSchema.parse(input),
  });
}
export async function setReservationStatus(
  slug: string,
  id: string,
  estado: "confirmada" | "rechazada" | "cancelada",
) {
  return rpc("local_reserva_estado", {
    p_slug: localSlugSchema.parse(slug),
    p_id: z.string().uuid().parse(id),
    p_estado: z.enum(["confirmada", "rechazada", "cancelada"]).parse(estado),
  });
}
