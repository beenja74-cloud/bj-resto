import {
  domainEventSchema,
  type DomainEvent,
  type DomainEventInput,
  type DomainEventOf,
  type DomainEventType,
} from "@/contracts/events";
import {
  consoleLogger,
  cryptoIdPort,
  systemClock,
  type ClockPort,
  type IdPort,
  type LoggerPort,
} from "@/platform/ports";

/**
 * Bus de eventos de dominio en proceso (Fase 5/8).
 *
 * - Valida cada evento con el contrato Zod antes de entregarlo: un evento
 *   inválido no llega a ningún consumidor.
 * - Deduplica por `eventId` (ventana acotada) para que un reintento del
 *   productor no haga actuar dos veces al consumidor.
 * - Entrega en orden de suscripción y espera a cada consumidor, así el
 *   productor puede `await publish()` y conservar el orden de efectos.
 * - Aísla fallos: si un consumidor lanza, se registra y los demás siguen;
 *   el productor nunca recibe la excepción de otro motor.
 */
export type DomainEventHandler<T extends DomainEventType> = (
  event: DomainEventOf<T>,
) => void | Promise<void>;

export interface PublishResult {
  accepted: boolean;
  duplicate: boolean;
  delivered: number;
  failed: number;
}

export interface DomainBus {
  publish<T extends DomainEventType>(
    input: DomainEventInput<T> & { type: T },
  ): Promise<PublishResult>;
  subscribe<T extends DomainEventType>(type: T, handler: DomainEventHandler<T>): () => void;
  /** Sólo para pruebas y cambio de tenant: olvida la ventana de duplicados. */
  resetDedup(): void;
}

export interface DomainBusDeps {
  clock?: ClockPort;
  ids?: IdPort;
  logger?: LoggerPort;
  dedupWindow?: number;
}

export function createDomainBus(deps: DomainBusDeps = {}): DomainBus {
  const clock = deps.clock ?? systemClock;
  const ids = deps.ids ?? cryptoIdPort;
  const logger = deps.logger ?? consoleLogger;
  const window = Math.max(1, deps.dedupWindow ?? 500);
  const handlers = new Map<DomainEventType, Set<(e: DomainEvent) => void | Promise<void>>>();
  const seen = new Set<string>();

  function remember(id: string) {
    seen.add(id);
    if (seen.size > window) {
      const oldest = seen.values().next().value;
      if (oldest !== undefined) seen.delete(oldest);
    }
  }

  return {
    async publish(input) {
      const candidate = {
        ...input,
        eventId: input.eventId ?? ids.newCommandId(),
        occurredAt: input.occurredAt ?? new Date(clock.now()).toISOString(),
        schemaVersion: 1 as const,
      };
      const parsed = domainEventSchema.safeParse(candidate);
      if (!parsed.success) {
        logger.log("warn", "evento de dominio inválido descartado", {
          type: (input as { type?: string }).type,
          issues: parsed.error.issues.map((i) => i.path.join(".")),
        });
        return { accepted: false, duplicate: false, delivered: 0, failed: 0 };
      }
      const event = parsed.data;
      if (seen.has(event.eventId)) {
        return { accepted: true, duplicate: true, delivered: 0, failed: 0 };
      }
      remember(event.eventId);

      let delivered = 0;
      let failed = 0;
      for (const handler of [...(handlers.get(event.type) ?? [])]) {
        try {
          await handler(event);
          delivered++;
        } catch (error) {
          failed++;
          logger.log("error", `consumidor de ${event.type} falló`, {
            eventId: event.eventId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      return { accepted: true, duplicate: false, delivered, failed };
    },

    subscribe(type, handler) {
      const set = handlers.get(type) ?? new Set();
      const h = handler as (e: DomainEvent) => void | Promise<void>;
      set.add(h);
      handlers.set(type, set);
      return () => {
        set.delete(h);
      };
    },

    resetDedup() {
      seen.clear();
    },
  };
}

/** Bus compartido de la app (una pestaña). */
export const domainBus: DomainBus = createDomainBus();
