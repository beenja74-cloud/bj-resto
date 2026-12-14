import "jsr:@supabase/functions-js/edge-runtime.d.ts";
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
};

const MAX_BATCH = 50;
const LEASE_SECONDS = 120;
const MAX_ERROR_LENGTH = 1000;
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
  // No incluye payload completo, precios, importes, PINs, tokens ni credenciales.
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

async function recordInternalAudit(
  client: SupabaseClient,
  event: OutboxEvent,
  workerId: string,
): Promise<void> {
  if (!ALLOWED_EVENT_TYPES.has(event.event_type)) {
    throw new Error(`Tipo de evento no soportado: ${event.event_type}`);
  }
  const reservationEvent = event.event_type.startsWith("reserva.");
  const { error } = await client.from("pos_outbox_worker_audit").insert({
    worker_id: workerId,
    event_id: event.event_id,
    sucursal_id: event.sucursal_id,
    event_type: event.event_type,
    outcome: reservationEvent ? "proveedor_no_configurado" : "interno_completado",
    error_message: reservationEvent ? "Evento preparado; falta configurar proveedor de correo/WhatsApp." : null,
  });
  if (error) throw error;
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
    {
      auth: { autoRefreshToken: false, persistSession: false },
    },
  );
  const workerId = `edge-${crypto.randomUUID()}`;
  const events = await claimEvents(client, workerId);
  const result: WorkerResult = {
    claimed: events.length,
    completed: 0,
    retried: 0,
    dead: 0,
    rejected: 0,
  };

  for (const event of events) {
    try {
      await recordInternalAudit(client, event, workerId);
      await complete(client, event, workerId);
      result.completed += 1;
      console.info(
        JSON.stringify({
          worker_id: workerId,
          mode: "internal_no_external_provider",
          event: sanitizedEvent(event),
        }),
      );
    } catch (error) {
      const message = errorMessage(error);
      await fail(client, event, workerId, message);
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

Deno.serve(async (request) => {
  if (request.method !== "POST") return json({ error: "Sólo POST" }, 405);
  try {
    const result = await runWorker();
    return json({ ok: true, mode: "internal_no_external_provider", ...result });
  } catch (error) {
    const message = errorMessage(error);
    console.error(JSON.stringify({ worker_error: message }));
    return json({ ok: false, error: message }, 500);
  }
});
