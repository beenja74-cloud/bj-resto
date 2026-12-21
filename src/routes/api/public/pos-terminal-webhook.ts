import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { jsonBodyTooLarge } from "@/contracts/api";
import { canApplyPaymentIntentStatus } from "@/lib/payment-intent-status";

/* ============================================================
 * Webhook de terminales de pago.
 *
 * El proveedor (Mercado Pago Point hoy; cualquier otro mañana) avisa aquí
 * cuando la máquina aprueba o rechaza el cobro, y la intención se cierra
 * sola en la caja. Sin firma válida no se escribe nada.
 *
 * Firma: HMAC-SHA256 del cuerpo crudo con el secreto POS_TERMINAL_WEBHOOK_SECRET,
 * en la cabecera `x-pos-signature`.
 * ========================================================== */

/**
 * Aviso del proveedor. No se declara una forma fija: llega de fuera, así que
 * se lee campo a campo y lo que no venga queda en `null`.
 */
type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : {};
}

/** Primer campo con contenido, como texto limpio; `null` si ninguno trae dato. */
function pickText(source: JsonRecord, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = source[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
  }
  return null;
}

function normalizeStatus(value: unknown): string {
  const s = String(value ?? "").toLowerCase();
  if (["approved", "aprobado", "finished", "paid", "success"].includes(s)) return "aprobado";
  if (["rejected", "rechazado", "failed", "declined", "error"].includes(s)) return "rechazado";
  if (["canceled", "cancelled", "anulado", "refunded"].includes(s)) return "anulado";
  if (["expired", "timeout"].includes(s)) return "expirado";
  return "pendiente";
}

/**
 * Límite de avisos por local: un proveedor (o alguien con la firma) que
 * bombardee un restaurante no debe frenar la caja de los demás.
 */
const golpes = new Map<string, number[]>();
function dentroDelLimite(local: string, limite = 120, ventanaMs = 60_000): boolean {
  const ahora = Date.now();
  const previos = (golpes.get(local) ?? []).filter((t) => ahora - t < ventanaMs);
  previos.push(ahora);
  golpes.set(local, previos);
  return previos.length <= limite;
}

export const Route = createFileRoute("/api/public/pos-terminal-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["POS_TERMINAL_WEBHOOK_SECRET"];
        if (!secret) return new Response("Webhook sin secreto configurado", { status: 503 });
        if (jsonBodyTooLarge(request, 128 * 1024))
          return new Response("Payload demasiado grande", { status: 413 });

        const raw = await request.text();
        if (new TextEncoder().encode(raw).byteLength > 128 * 1024)
          return new Response("Payload demasiado grande", { status: 413 });
        const given = Buffer.from(request.headers.get("x-pos-signature") ?? "");
        const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
        if (given.length !== expected.length || !timingSafeEqual(given, expected))
          return new Response("Firma inválida", { status: 401 });

        let payload: JsonRecord;
        try {
          payload = asRecord(JSON.parse(raw));
        } catch {
          return new Response("JSON inválido", { status: 400 });
        }

        const externalId =
          pickText(asRecord(payload["data"]), "id") ??
          pickText(payload, "payment_intent_id", "id") ??
          "";
        if (!externalId) return new Response("Sin identificador de cobro", { status: 400 });

        const status = normalizeStatus(payload["state"] ?? payload["status"] ?? payload["action"]);
        const provider = pickText(payload, "provider") ?? "mercadopago";

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Primero se ubica la intención concreta (con su local) y recién ahí se
        // cierra por id. Así un `external_id` repetido o adivinado no puede
        // cerrar el cobro de otro restaurante.
        const encontrada = await supabaseAdmin
          .from("payment_intents")
          .select("id, sucursal_id, tenant_id, status")
          .eq("provider", provider)
          .eq("external_id", externalId)
          .order("created_at", { ascending: false })
          .limit(2);
        const filas = encontrada.data ?? [];
        if (encontrada.error) return new Response("No se pudo leer el cobro", { status: 500 });
        if (filas.length === 0) return new Response("Cobro desconocido", { status: 404 });
        if (filas.length > 1) return new Response("Cobro ambiguo entre locales", { status: 409 });

        const intent = filas[0] as {
          id: string;
          sucursal_id: string | null;
          tenant_id: string | null;
          status: string;
        };
        if (!intent.sucursal_id || !intent.tenant_id)
          return new Response("Cobro sin linaje de tenant/sucursal", { status: 409 });
        const operativa = await supabaseAdmin.rpc("pos_sucursal_operativa", {
          p_sucursal: intent.sucursal_id,
        });
        if (operativa.error || operativa.data !== true)
          return new Response("La sucursal del cobro no está operativa", { status: 410 });
        if (!dentroDelLimite(intent.sucursal_id ?? "sin-local"))
          return new Response("Demasiados avisos para este local", { status: 429 });
        if (!canApplyPaymentIntentStatus(intent.status, status)) return new Response("ok");

        const { error } = await supabaseAdmin
          .from("payment_intents")
          .update({
            status,
            auth_code: pickText(payload, "authorization_code"),
            card_last4: pickText(asRecord(payload["card"]), "last_four_digits"),
            card_brand: pickText(asRecord(payload["card"]), "brand"),

            raw: payload,
            updated_at: new Date().toISOString(),
          })
          .eq("id", intent.id)
          .eq("tenant_id", intent.tenant_id)
          .eq("sucursal_id", intent.sucursal_id)
          // Evita que dos webhooks concurrentes sobrescriban una transición
          // que ya ocurrió después de la lectura anterior.
          .eq("status", intent.status);
        if (error) return new Response("No se pudo actualizar el cobro", { status: 500 });

        return new Response("ok");
      },
    },
  },
});
