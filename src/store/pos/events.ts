import type { DomainEventInput, DomainEventType } from "@/contracts/events";
import { domainBus, type DomainBus, type PublishResult } from "@/platform/events/bus";
import { resolvePosScope, type PosScope } from "@/lib/tenant/pos-scope";

/**
 * Publica un evento de dominio del POS con el scope validado en servidor.
 *
 * Nunca lanza: el hecho ya ocurrió (línea anulada, comanda entregada) y un
 * fallo al avisar a otro motor no debe deshacerlo ni romper la pantalla. Si
 * el scope no se puede resolver, el evento no sale (falla cerrado).
 */
export async function emitPosEvent<T extends DomainEventType>(
  input: Omit<DomainEventInput<T>, "tenantId" | "sucursalId"> & { type: T },
  opts: { scope?: PosScope; bus?: DomainBus } = {},
): Promise<PublishResult | null> {
  try {
    const scope = opts.scope ?? (await resolvePosScope());
    const bus = opts.bus ?? domainBus;
    return await bus.publish({
      ...input,
      tenantId: scope.tenantId,
      sucursalId: scope.sucursalId,
    } as DomainEventInput<T> & { type: T });
  } catch {
    return null;
  }
}
