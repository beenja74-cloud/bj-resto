import { createFileRoute } from "@tanstack/react-router";

import { withTenant } from "@/lib/tenant/withTenant";
import { jsonBodyTooLarge, terminalChargeSchema, type TerminalChargeInput } from "@/contracts/api";

/* ============================================================
 * Cobro en terminales de nube (Mercado Pago Point).
 *
 * Va por el servidor para que el access token del proveedor nunca llegue al
 * navegador. La autenticación ya no depende del `Origin` (que cualquiera puede
 * omitir): `withTenant` exige el token del turno, comprueba el permiso
 * «cobrar» contra la base y resuelve el local dueño del cobro, con límite de
 * llamadas por local.
 * ========================================================== */

export const Route = createFileRoute("/api/public/pos-terminal-charge")({
  server: {
    handlers: {
      POST: withTenant(
        async (ctx, request) => {
          if (jsonBodyTooLarge(request, 16 * 1024))
            return Response.json({ error: "Payload demasiado grande" }, { status: 413 });

          let body: TerminalChargeInput;
          try {
            const parsed = terminalChargeSchema.safeParse(await request.json());
            if (!parsed.success)
              return Response.json({ error: "Datos de cobro inválidos" }, { status: 400 });
            body = parsed.data;
          } catch {
            return Response.json({ error: "JSON inválido" }, { status: 400 });
          }

          const amount = body.amount;
          const deviceId = body.deviceId;

          // La máquina tiene que pertenecer al local del turno: así un local no
          // puede lanzar cobros en el Point de otro restaurante.
          if (ctx.sucursalId) {
            const term = await ctx.db
              .from("payment_terminals")
              .select("id, sucursal_id, config")
              .eq("tenant_id", ctx.tenantId)
              .eq("sucursal_id", ctx.sucursalId)
              .eq("active", true)
              .limit(200);
            if (term.error)
              return Response.json(
                { error: "No se pudo validar la terminal de este local" },
                { status: 503 },
              );
            const suya = (term.data ?? []).some(
              (t) =>
                String((t.config as Record<string, unknown> | null)?.["device_id"] ?? "") ===
                deviceId,
            );
            if (!suya)
              return Response.json(
                { error: "Esa máquina no pertenece a este local" },
                { status: 403 },
              );
          }

          const token = process.env["MERCADOPAGO_ACCESS_TOKEN"];
          if (!token)
            return Response.json(
              { error: "Falta el secreto MERCADOPAGO_ACCESS_TOKEN en el proyecto" },
              { status: 503 },
            );

          try {
            const res = await fetch(
              `https://api.mercadopago.com/point/integration-api/devices/${encodeURIComponent(deviceId)}/payment-intents`,
              {
                method: "POST",
                headers: {
                  authorization: `Bearer ${token}`,
                  "content-type": "application/json",
                  "x-idempotency-key": body.clientKey,
                },
                signal: AbortSignal.timeout(10_000),
                body: JSON.stringify({
                  amount: Math.round(amount),
                  description: String(body.reference ?? "Consumo"),
                  additional_info: {
                    external_reference: body.clientKey,
                    print_on_terminal: true,
                  },
                }),
              },
            );
            const data = (await res.json().catch(() => null)) as {
              id?: string;
              state?: string;
              message?: string;
            } | null;
            if (!res.ok)
              return Response.json(
                { error: data?.message ?? `Mercado Pago respondió ${res.status}` },
                { status: 502 },
              );

            // Enlaza el identificador externo únicamente con la intención
            // idempotente que ya pertenece al tenant y sucursal resueltos.
            if (data?.id) {
              const linked = await ctx.db
                .from("payment_intents")
                .update({ external_id: String(data.id), updated_at: new Date().toISOString() })
                .eq("provider", "mercadopago")
                .eq("client_key", body.clientKey)
                .eq("tenant_id", ctx.tenantId)
                .eq("sucursal_id", ctx.sucursalId)
                .eq("status", "pendiente")
                .select("id")
                .maybeSingle();
              if (linked.error || !linked.data)
                return Response.json(
                  {
                    id: data.id,
                    status: data.state ?? "pendiente",
                    warning: "Cobro enviado; conciliación de la intención pendiente.",
                  },
                  { status: 202 },
                );
            }

            return Response.json({ id: data?.id ?? null, status: data?.state ?? "pendiente" });
          } catch {
            return Response.json({ error: "No se pudo contactar a Mercado Pago" }, { status: 502 });
          }
        },
        { accion: "cobrar", limite: 40, ventanaSegundos: 60 },
      ),
    },
  },
});
