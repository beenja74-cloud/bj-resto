import { z } from "zod";

/**
 * Contrato de eventos de dominio entre motores (Fase 5/8).
 *
 * Los motores no se llaman entre sí: el productor publica un hecho ya
 * ocurrido y cada consumidor reacciona por su cuenta. Este contrato es el
 * del bus en proceso (`src/platform/events/bus.ts`); el envelope coincide
 * con el del outbox del servidor (`eventId`, `type`, `schemaVersion`,
 * `occurredAt`, `tenantId`, `sucursalId`) para poder moverlo a un transporte
 * durable sin cambiar productores ni consumidores.
 *
 * Un evento NO concede autorización: tenant/sucursal vienen del scope
 * resuelto en servidor (`resolvePosScope`) y el consumidor los vuelve a
 * comparar con su scope actual antes de actuar. Ningún payload lleva montos
 * de dinero calculados en el navegador.
 */

const uuidish = z.string().min(1).max(128);

const envelope = {
  eventId: uuidish,
  schemaVersion: z.literal(1),
  occurredAt: z.string().datetime({ offset: true }),
  tenantId: uuidish,
  sucursalId: uuidish,
};

export const comandaLineSchema = z.object({
  name: z.string().min(1).max(200),
  qty: z.number().finite().nonnegative(),
  itemId: z.string().max(128).nullable().optional(),
});

export const pedidoEnviadoACocinaSchema = z.object({
  ...envelope,
  type: z.literal("pedidos.enviado_a_cocina"),
  payload: z.object({
    tableId: uuidish,
    orderId: uuidish.nullable(),
    lineIds: z.array(uuidish).min(1),
    /** true si la red cayó y el envío quedó en la cola offline. */
    queuedOffline: z.boolean(),
  }),
});

export const pedidoLineaAnuladaSchema = z.object({
  ...envelope,
  type: z.literal("pedidos.linea_anulada"),
  payload: z.object({
    tableId: uuidish,
    lineId: uuidish,
    /** Clave del cliente: puede ser distinta del ID servidor tras una colisión. */
    clientKey: uuidish.optional(),
    /** Ausente en productores antiguos; no debe interpretarse como confirmación. */
    queuedOffline: z.boolean().optional(),
    reason: z.string().min(1).max(500),
  }),
});

export const comandaEntregadaSchema = z.object({
  ...envelope,
  type: z.literal("cocina.comanda_entregada"),
  payload: z.object({
    ticketId: uuidish,
    tableCode: z.string().max(64),
    lines: z.array(comandaLineSchema),
  }),
});

/** La carta marcó un producto como disponible/agotado (sin montos). */
export const cartaDisponibilidadCambiadaSchema = z.object({
  ...envelope,
  type: z.literal("carta.disponibilidad_cambiada"),
  payload: z.object({
    itemId: uuidish,
    name: z.string().min(1).max(200),
    available: z.boolean(),
  }),
});

export const domainEventSchema = z.discriminatedUnion("type", [
  pedidoEnviadoACocinaSchema,
  pedidoLineaAnuladaSchema,
  comandaEntregadaSchema,
  cartaDisponibilidadCambiadaSchema,
]);

export type DomainEvent = z.infer<typeof domainEventSchema>;
export type DomainEventType = DomainEvent["type"];
export type DomainEventOf<T extends DomainEventType> = Extract<DomainEvent, { type: T }>;
export type DomainEventInput<T extends DomainEventType> = Omit<
  DomainEventOf<T>,
  "eventId" | "schemaVersion" | "occurredAt"
> & { eventId?: string; occurredAt?: string };
