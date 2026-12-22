/**
 * Guarda de scope entre motores (Fase 2).
 *
 * Al cambiar de tenant/sucursal (A -> B) ninguna respuesta tardía de A debe
 * repoblar el store de B. Los stores por motor se ligan a un scope ya
 * validado en servidor (`tenantId + sucursalId`, nunca IDs del navegador
 * como autorización) y descartan todo lo que llegue con otro scope.
 */

export interface MotorScope {
  tenantId: string;
  sucursalId: string;
  actorId?: string | null;
}

export function motorScopeKey(scope: MotorScope): string {
  return `${scope.tenantId}::${scope.sucursalId}::${scope.actorId ?? ""}`;
}

export function sameMotorScope(a: MotorScope, b: MotorScope): boolean {
  return motorScopeKey(a) === motorScopeKey(b);
}

/**
 * Token de generación por scope: cada cambio A -> B invalida las cargas
 * iniciadas en A. El consumidor captura el token al partir y, antes de
 * aplicar el resultado, confirma que sigue siendo el vigente.
 */
export function createScopeGuard(initial: MotorScope) {
  let scope: MotorScope = initial;
  let generation = 0;
  return {
    get scope(): MotorScope {
      return scope;
    },
    get generation(): number {
      return generation;
    },
    /** Cambia el scope activo e invalida todo lo iniciado antes. */
    switchTo(next: MotorScope): void {
      if (!sameMotorScope(scope, next)) {
        scope = next;
        generation += 1;
      }
    },
    /** Marca para una carga asíncrona iniciada en el scope actual. */
    mark(): { scope: MotorScope; generation: number } {
      return { scope, generation };
    },
    /** `true` sólo si la marca pertenece al scope/generación vigente. */
    isCurrent(mark: { scope: MotorScope; generation: number }): boolean {
      return mark.generation === generation && sameMotorScope(mark.scope, scope);
    },
  };
}

export type ScopeGuard = ReturnType<typeof createScopeGuard>;
