import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { agendaResponseSchema, localSlugSchema, reservationSchema } from "./local-agenda";
import { publicAgendaRpc } from "./local-agenda.server";

async function invokeReservationOutbox(): Promise<boolean> {
  const supabaseUrl = (
    process.env["SUPABASE_URL"] ?? "https://nvbrgayfxauqbzwhynmb.supabase.co"
  ).replace(/\/$/, "");
  const secretKey = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim();
  if (!secretKey) {
    console.error(
      JSON.stringify({ event: "reservation_outbox_invoke_failed", reason: "missing_server_key" }),
    );
    return false;
  }

  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/bjresto-outbox-worker`, {
      method: "POST",
      headers: { apikey: secretKey, "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.error(
        JSON.stringify({ event: "reservation_outbox_invoke_failed", status: response.status }),
      );
      return false;
    }
    const result = (await response.json().catch(() => null)) as {
      ok?: boolean;
      emailFailed?: number;
    } | null;
    return result?.ok === true && (result.emailFailed ?? 0) === 0;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "reservation_outbox_invoke_failed",
        error: error instanceof Error ? error.name : "unknown",
      }),
    );
    return false;
  }
}

export const getLocalAgenda = createServerFn({ method: "GET" })
  .validator((data) => z.object({ slug: localSlugSchema }).parse(data))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const result = await publicAgendaRpc("local_agenda_publica", { p_slug: data.slug });
    if (!result.ok) return { available: false, eventos: [], error: result.error };
    const parsed = agendaResponseSchema.safeParse(result.data);
    return parsed.success
      ? { available: true, eventos: parsed.data.eventos, error: null }
      : { available: false, eventos: [], error: "No pudimos cargar la agenda del local." };
  });

export const requestLocalReservation = createServerFn({ method: "POST" })
  .validator((data) => reservationSchema.parse(data))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const result = await publicAgendaRpc("local_reserva_solicitar", {
      p_slug: data.slug,
      p_request_id: data.requestId,
      p_datos: data,
    });
    if (!result.ok) return { ok: false, error: result.error };
    const receipt = z
      .object({ id: z.string().uuid(), estado: z.literal("pendiente") })
      .safeParse(result.data);
    if (!receipt.success) {
      return {
        ok: false,
        error: "No pudimos verificar tu solicitud. Consulta al local antes de volver a enviarla.",
      };
    }

    // Landing y carta BDM comparten esta RPC. Persistimos primero; después el worker notifica.
    if (data.slug === "bdm-lounge" && !(await invokeReservationOutbox())) {
      return {
        ok: false,
        error:
          "La solicitud quedó registrada, pero el aviso a BDM está pendiente. Vuelve a intentarlo; la solicitud no se duplicará.",
      };
    }
    return { ok: true, error: null };
  });
