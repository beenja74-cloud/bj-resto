import { describe, expect, it } from "vitest";
import { createGarzonajeStore } from "@/modules/garzonaje/store";
import { createCocinaStore } from "@/modules/cocina/store";
import { createCartaStore } from "@/modules/carta/store";
import { createScopeGuard, motorScopeKey, sameMotorScope } from "@/modules/scope-guard";

const A = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  sucursalId: "22222222-2222-4222-8222-222222222222",
  actorId: "staff-a",
};
const B = {
  tenantId: "33333333-3333-4333-8333-333333333333",
  sucursalId: "44444444-4444-4444-8444-444444444444",
  actorId: "staff-b",
};

describe("guarda de scope por motor (Fase 2)", () => {
  it("A -> B invalida las cargas tardías de A: no repueblan el store B", async () => {
    const guard = createScopeGuard(A);
    const store = createGarzonajeStore();
    const markA = guard.mark();

    // Carga iniciada en A que resuelve tarde, ya con B activo.
    const lateA = new Promise<string[]>((resolve) => setTimeout(() => resolve(["mesa-de-A"]), 5));
    guard.switchTo(B);
    store.setState({ tables: [], sections: [], tenantScope: motorScopeKey(B) });

    const result = await lateA;
    if (guard.isCurrent(markA)) {
      store.setState({
        tables: result.map((code) => ({ id: code, code }) as never),
      });
    }
    expect(guard.isCurrent(markA)).toBe(false);
    expect(store.getState().tables).toEqual([]);
    expect(store.getState().tenantScope).toBe(motorScopeKey(B));
  });

  it("misma sucursal con otro actor también invalida (scope completo)", () => {
    expect(sameMotorScope(A, { ...A, actorId: "otro" })).toBe(false);
    expect(sameMotorScope(A, A)).toBe(true);
    expect(motorScopeKey(A)).toContain(A.tenantId);
  });

  it("factories por motor arrancan vacíos y ligan su scope", () => {
    const cocina = createCocinaStore({ tenantScope: motorScopeKey(A) });
    const carta = createCartaStore({ tenantScope: motorScopeKey(B) });
    expect(cocina.getState().tickets).toEqual([]);
    expect(carta.getState().menu).toEqual([]);
    expect(cocina.getState().tenantScope).toBe(motorScopeKey(A));
    expect(carta.getState().tenantScope).toBe(motorScopeKey(B));
  });
});
