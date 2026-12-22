import {
  backoffWithJitter,
  motorForKind,
  type OfflineCommandEnvelope,
  type OfflineMotor,
} from "@/contracts/offline";

/**
 * Coordinador offline común (Fase 3 — PLAN-ESCALAMIENTO-MODULAR).
 *
 * Separa la cola local del navegador del outbox del servidor (pos_command_outbox):
 * son componentes distintos con garantías distintas. Este coordinador NO promete
 * entrega exactamente una vez: el efecto único depende de la idempotencia
 * transaccional del servidor (pos_checkout / pos_order_line_create).
 *
 * Reglas que hace cumplir:
 * - Persistir antes de reflejar: `enqueue` guarda vía el puerto `persist`
 *   ANTES de emitir el nuevo estado a los suscriptores.
 * - Nunca reasignar: un comando conserva su sucursalSlug de origen; al drenar
 *   se bloquea para revisión humana si el scope activo cambió.
 * - Orden sólo por agregado dependiente; concurrencia 1 por defecto (FIFO
 *   estricto, igual que la cola heredada, para no adelantar dependencias).
 * - Backoff con jitter para fallos transitorios; bloqueo para rechazos de
 *   negocio (nunca se borra en silencio).
 * - Lease entre pestañas vía puerto inyectable (localStorage en producción,
 *   memoria en tests): una sola pestaña drena a la vez.
 */

export interface OfflineCommand<Payload = unknown> extends OfflineCommandEnvelope {
  payload: Payload;
}

export interface CoordinatorPorts<Payload = unknown> {
  /** Persiste el snapshot completo. Debe resolver antes de emitir. */
  persist: (ops: OfflineCommand<Payload>[]) => Promise<void>;
  /**
   * Toma el lease de drenaje. `false` = otra pestaña está drenando.
   * Puede ser asíncrono (Web Locks API, ver lease.ts) o síncrono (tests).
   */
  acquireLease?: () => boolean | Promise<boolean>;
  releaseLease?: () => void | Promise<void>;
  /** Ejecuta un comando contra el servidor (adaptador del motor). */
  execute: (op: OfflineCommand<Payload>) => Promise<unknown>;
  /**
   * Scope activo validado en servidor (slug). Puede resolverlo en cada
   * drenaje (RPC pos_scope_operativo); jamás se acepta un slug del
   * navegador como autorización.
   */
  activeSlug: () => string | null | Promise<string | null>;
  isNetworkFailure: (error: unknown) => boolean;
  now?: () => number;
  random?: () => number;
  onSynced?: () => void;
}

export interface CoordinatorState<Payload = unknown> {
  ops: OfflineCommand<Payload>[];
  syncing: boolean;
  lastSyncAt: number | null;
}

export interface EnqueueInput<Payload> {
  commandId: string;
  kind: OfflineCommandEnvelope["kind"];
  payload: Payload;
  sucursalSlug: string | null;
  motor?: OfflineMotor;
  idempotencyKey?: string;
  aggregateId?: string;
  sequence?: number;
  correlationId?: string;
  causationId?: string;
  schemaVersion?: number;
}

export function createOfflineCoordinator<Payload = unknown>(ports: CoordinatorPorts<Payload>) {
  const now = ports.now ?? Date.now;
  const random = ports.random ?? Math.random;
  let state: CoordinatorState<Payload> = { ops: [], syncing: false, lastSyncAt: null };
  const listeners = new Set<() => void>();
  let draining = false;

  function emit() {
    for (const l of listeners) l();
  }
  function setOps(ops: OfflineCommand<Payload>[]) {
    state = { ...state, ops };
    emit();
  }

  return {
    getState: (): CoordinatorState<Payload> => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Restaura el snapshot persistido (migración v3 -> envelope v1). */
    restore(ops: OfflineCommand<Payload>[]) {
      setOps(ops);
    },
    /**
     * Encola y PERSISTE antes de reflejar. Si persistir falla, el comando no
     * aparece como pendiente (nunca se muestra trabajo que no sobrevivió a un
     * reinicio).
     */
    async enqueue(input: EnqueueInput<Payload>): Promise<OfflineCommand<Payload>> {
      const op: OfflineCommand<Payload> = {
        commandId: input.commandId,
        schemaVersion: input.schemaVersion ?? 1,
        kind: input.kind,
        motor: input.motor ?? motorForKind(input.kind),
        ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
        sucursalSlug: input.sucursalSlug,
        ...(input.aggregateId ? { aggregateId: input.aggregateId } : {}),
        ...(input.sequence !== undefined ? { sequence: input.sequence } : {}),
        ...(input.correlationId ? { correlationId: input.correlationId } : {}),
        ...(input.causationId ? { causationId: input.causationId } : {}),
        at: now(),
        tries: 0,
        nextTry: 0,
        blocked: false,
        lastError: null,
        payload: input.payload,
      };
      const next = [...state.ops, op];
      await ports.persist(next);
      setOps(next);
      return op;
    },
    async discard(commandId: string): Promise<void> {
      const next = state.ops.filter((o) => o.commandId !== commandId);
      await ports.persist(next);
      setOps(next);
    },
    async retry(commandId: string): Promise<void> {
      const next = state.ops.map((o) =>
        o.commandId === commandId ? { ...o, blocked: false, lastError: null, nextTry: 0 } : o,
      );
      await ports.persist(next);
      setOps(next);
      await this.drain();
    },
    /**
     * Drena en FIFO estricto: ante el primer fallo se detiene (no adelanta
     * operaciones dependientes). Rechazo de negocio = bloqueado para revisión.
     * Scope distinto al de origen = bloqueado, jamás reasignado.
     */
    async drain(): Promise<{ sent: number }> {
      if (draining) return { sent: 0 };
      if (ports.acquireLease && !(await ports.acquireLease())) return { sent: 0 };
      draining = true;
      state = { ...state, syncing: true };
      emit();
      let sent = 0;
      try {
        const due = state.ops.filter((o) => !o.blocked && o.nextTry <= now());
        for (const op of due) {
          if (op.sucursalSlug !== (await ports.activeSlug())) {
            const blocked: OfflineCommand<Payload> = {
              ...op,
              blocked: true,
              lastError:
                "El scope operativo del servidor cambió; revisar esta operación en su sucursal original",
            };
            const next = state.ops.map((o) => (o.commandId === op.commandId ? blocked : o));
            await ports.persist(next);
            setOps(next);
            continue;
          }
          try {
            await ports.execute(op);
            const next = state.ops.filter((o) => o.commandId !== op.commandId);
            try {
              await ports.persist(next);
            } catch (persistError) {
              // El servidor ya confirmó el comando: se cuenta como enviado
              // aunque la persistencia local falle. Al reiniciar se reenviará
              // con la misma clave idempotente y el servidor lo deduplicará.
              sent += 1;
              throw persistError;
            }
            sent += 1;
            setOps(next);
          } catch (e) {
            if (state.ops.some((o) => o.commandId === op.commandId) && sent > 0) {
              // Fallo de persistencia tras un envío confirmado (catch interno
              // de arriba ya contó `sent`): se detiene el drenaje sin marcar
              // nada más. El comando queda en memoria; al reiniciar se
              // reenviará con su clave idempotente y el servidor lo deducirá.
              break;
            }
            const message = e instanceof Error ? e.message : "Error desconocido";
            const network = ports.isNetworkFailure(e);
            const failed: OfflineCommand<Payload> = {
              ...op,
              tries: op.tries + 1,
              lastError: message,
              blocked: !network,
              nextTry: network ? now() + backoffWithJitter(op.tries + 1, random) : 0,
            };
            const next = state.ops.map((o) => (o.commandId === op.commandId ? failed : o));
            await ports.persist(next);
            setOps(next);
            break;
          }
        }
      } finally {
        draining = false;
        await ports.releaseLease?.();
        state = { ...state, syncing: false, lastSyncAt: sent > 0 ? now() : state.lastSyncAt };
        emit();
        if (sent > 0) ports.onSynced?.();
      }
      return { sent };
    },
  };
}

export type OfflineCoordinator<Payload = unknown> = ReturnType<
  typeof createOfflineCoordinator<Payload>
>;
