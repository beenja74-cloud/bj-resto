import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "npm:@supabase/server@1";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

type OutboxEvent = {
  id: string;
  event_id: string;
  sucursal_id: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string | null;
  payload: Record<string, unknown>;
  attempts: number;
};

type WorkerResult = {
  claimed: number;
  completed: number;
  retried: number;
  dead: number;
  rejected: number;
  emailSent: number;
  emailFailed: number;
};

type ReservationRow = {
  id: string;
  nombre: string;
  telefono: string;
  email: string | null;
  fecha: string;
  personas: number;
  notas: string | null;
  estado: string;
};

type AuditOutcome = "interno_completado" | "error";

const MAX_BATCH = 50;
const LEASE_SECONDS = 120;
const MAX_ERROR_LENGTH = 1000;
const BDM_MANAGER_EMAIL = "diego.almendras103@gmail.com";
const BDM_FROM_EMAIL = "BDM Lounge <reservas@bjresto.com>";
const ALLOWED_EVENT_TYPES = new Set([
  "demo.vencida",
  "integridad.alerta",
  "sucursal.activada",
  "ticket.atrasado",
  "diferencia.caja",
  "reserva.solicitud_recibida",
  "reserva.estado_actualizado",
]);

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function requiredEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`Falta variable de entorno ${name}`);
  return value;
}

function sanitizedEvent(event: OutboxEvent) {
  // No incluye payload original, datos personales, precios, PINs, tokens ni credenciales.
  return {
    event_id: event.event_id,
    event_type: event.event_type,
    aggregate_type: event.aggregate_type,
    aggregate_id: event.aggregate_id,
    sucursal_id: event.sucursal_id,
    attempts: event.attempts,
  };
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, MAX_ERROR_LENGTH);
}

async function sendBdmReservationEmail(
  client: SupabaseClient,
  event: OutboxEvent,
): Promise<"sent" | "skipped"> {
  if (event.event_type !== "reserva.solicitud_recibida") return "skipped";
  if (event.aggregate_type !== "local_reserva" || !event.aggregate_id) {
    throw new Error("Evento de reserva sin identificador válido");
  }

  const { data: branch, error: branchError } = await client
    .from("saas_sucursales")
    .select("slug")
    .eq("id", event.sucursal_id)
    .maybeSingle();
  if (branchError) throw new Error("No se pudo identificar el local de la reserva");
  if (branch?.slug !== "bdm-lounge") return "skipped";

  const { data, error } = await client
    .from("local_reservas")
    .select("id,nombre,telefono,email,fecha,personas,notas,estado")
    .eq("id", event.aggregate_id)
    .eq("sucursal_id", event.sucursal_id)
    .maybeSingle();
  if (error) throw new Error("No se pudo cargar la solicitud de reserva");
  if (!data) throw new Error("No se encontró la solicitud de reserva");
  const reservation = data as ReservationRow;
  const date = new Date(reservation.fecha);
  if (Number.isNaN(date.getTime())) throw new Error("Fecha de reserva inválida");
  const formattedDate = date.toLocaleString("es-CL", {
    timeZone: "America/Santiago",
    dateStyle: "full",
    timeStyle: "short",
  });
  const text = [
    "Nueva solicitud de reserva de mesas para BDM Lounge.",
    "",
    `Nombre: ${reservation.nombre}`,
    `Teléfono: ${reservation.telefono}`,
    `Correo: ${reservation.email || "No informado"}`,
    `Fecha y hora (Chile): ${formattedDate}`,
    `Personas: ${reservation.personas}`,
    `Comentarios: ${reservation.notas?.trim() || "Sin comentarios"}`,
    `Estado: ${reservation.estado}`,
    `ID de solicitud: ${reservation.id}`,
    "",
    "La solicitud está pendiente de confirmación; todavía no corresponde a una mesa confirmada.",
  ].join("\n");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${requiredEnv("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `bjresto-reservation-${event.event_id}`,
    },
    body: JSON.stringify({
      from: BDM_FROM_EMAIL,
      to: [BDM_MANAGER_EMAIL],
      subject: "Nueva solicitud de reserva · BDM Lounge",
      text,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Resend respondió HTTP ${response.status}`);
  return "sent";
}

async function recordInternalAudit(
  client: SupabaseClient,
  event: OutboxEvent,
  workerId: string,
  outcome: AuditOutcome = "interno_completado",
  error: string | null = null,
): Promise<void> {
  if (!ALLOWED_EVENT_TYPES.has(event.event_type)) {
    throw new Error(`Tipo de evento no soportado: ${event.event_type}`);
  }
  const { error: auditError } = await client.from("pos_outbox_worker_audit").insert({
    worker_id: workerId,
    event_id: event.event_id,
    sucursal_id: event.sucursal_id,
    event_type: event.event_type,
    outcome,
    error_message: error,
  });
  if (auditError) throw new Error("No se pudo registrar la auditoría del evento");
}

async function claimEvents(client: SupabaseClient, workerId: string): Promise<OutboxEvent[]> {
  const { data, error } = await client.rpc("pos_outbox_claim", {
    p_worker_id: workerId,
    p_limit: MAX_BATCH,
    p_lease_seconds: LEASE_SECONDS,
  });
  if (error) throw error;
  return (data ?? []) as OutboxEvent[];
}

async function complete(client: SupabaseClient, event: OutboxEvent, workerId: string) {
  const { data, error } = await client.rpc("pos_outbox_complete", {
    p_id: event.id,
    p_worker_id: workerId,
  });
  if (error) throw error;
  if (data !== true) throw new Error("El evento no pudo marcarse como completado");
}

async function fail(client: SupabaseClient, event: OutboxEvent, workerId: string, message: string) {
  const { data, error } = await client.rpc("pos_outbox_fail", {
    p_id: event.id,
    p_worker_id: workerId,
    p_error: message,
    p_retry_seconds: Math.min(900, Math.max(30, 2 ** Math.min(event.attempts, 5) * 10)),
    p_max_attempts: 12,
  });
  if (error) throw error;
  if (data !== true) throw new Error("El evento no pudo marcarse como fallido");
}

async function runWorker(): Promise<WorkerResult> {
  const client = createClient(
    requiredEnv("SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const workerId = `edge-${crypto.randomUUID()}`;
  const events = await claimEvents(client, workerId);
  const result: WorkerResult = {
    claimed: events.length,
    completed: 0,
    retried: 0,
    dead: 0,
    rejected: 0,
    emailSent: 0,
    emailFailed: 0,
  };

  for (const event of events) {
    try {
      const emailStatus = await sendBdmReservationEmail(client, event);
      await recordInternalAudit(client, event, workerId);
      await complete(client, event, workerId);
      result.completed += 1;
      if (emailStatus === "sent") result.emailSent += 1;
      console.info(
        JSON.stringify({
          worker_id: workerId,
          mode: "resend_bdm_reservations",
          email_status: emailStatus,
          event: sanitizedEvent(event),
        }),
      );
    } catch (error) {
      const message = errorMessage(error);
      await fail(client, event, workerId, message);
      try {
        await recordInternalAudit(client, event, workerId, "error", message);
      } catch {
        // The outbox failure record remains authoritative if audit insertion is unavailable.
      }
      if (event.event_type === "reserva.solicitud_recibida") result.emailFailed += 1;
      if (event.attempts >= 12) result.dead += 1;
      else result.retried += 1;
      if (message.startsWith("Tipo de evento no soportado")) result.rejected += 1;
      console.error(
        JSON.stringify({ worker_id: workerId, event: sanitizedEvent(event), error: message }),
      );
    }
  }
  return result;
}

Deno.serve(
  withSupabase({ auth: "secret" }, async (request) => {
    if (request.method !== "POST") return json({ error: "Sólo POST" }, 405);
    try {
      const result = await runWorker();
      return json({ ok: true, mode: "resend_bdm_reservations", ...result });
    } catch (error) {
      const message = errorMessage(error);
      console.error(JSON.stringify({ worker_error: message }));
      return json({ ok: false, error: message }, 500);
    }
  }),
);
