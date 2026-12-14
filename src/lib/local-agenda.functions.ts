import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { agendaResponseSchema, localSlugSchema, reservationSchema } from "./local-agenda";
import { publicAgendaRpc } from "./local-agenda.server";

export const getLocalAgenda = createServerFn({ method: "GET" })
  .validator((data) => z.object({ slug: localSlugSchema }).parse(data))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const result = await publicAgendaRpc("local_agenda_publica", { p_slug: data.slug });
    if (!result.ok) return { available: false, eventos: [], error: result.error };
    const parsed = agendaResponseSchema.safeParse(result.data);
    return parsed.success ? { available: true, eventos: parsed.data.eventos, error: null } : { available: false, eventos: [], error: "No pudimos cargar la agenda del local." };
  });
export const requestLocalReservation = createServerFn({ method: "POST" })
  .validator((data) => reservationSchema.parse(data))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const result = await publicAgendaRpc("local_reserva_solicitar", { p_slug: data.slug, p_request_id: data.requestId, p_datos: data });
    if (!result.ok) return { ok: false, error: result.error };
    const receipt = z.object({ id: z.string().uuid(), estado: z.literal("pendiente") }).safeParse(result.data);
    return receipt.success ? { ok: true, error: null } : { ok: false, error: "No pudimos verificar tu solicitud. Consulta al local antes de volver a enviarla." };
  });
