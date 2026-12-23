import { describe, expect, it, vi } from "vitest";

import { administracionSelector, createAdministracionStore } from "@/modules/administracion/store";
import { motorScopeKey } from "@/modules/scope-guard";

const SCOPE_A = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  sucursalId: "22222222-2222-4222-8222-222222222222",
  actorId: "encargado-a",
};

describe("motor administración (Fase 6)", () => {
  it("factory por scope arranca sin equipo, actor ni avisos de otro scope", () => {
    const store = createAdministracionStore({ tenantScope: motorScopeKey(SCOPE_A) });
    const s = store.getState();
    expect(s.staff).toEqual([]);
    expect(s.actor).toBeNull();
    expect(s.operationalNotices).toEqual([]);
    expect(s.tenantScope).toBe(motorScopeKey(SCOPE_A));
  });

  it("no expone pedidos, mesas, cobros ni carta", () => {
    const s = createAdministracionStore().getState() as unknown as Record<string, unknown>;
    for (const key of ["orders", "tables", "payments", "menu", "tickets", "pay"]) {
      expect(key in s).toBe(false);
    }
  });

  it("setActor delega tal cual al slice", () => {
    const setActor = vi.fn();
    const store = createAdministracionStore({ setActor });
    store.getState().setActor(null);
    expect(setActor).toHaveBeenCalledWith(null);
  });

  it("administracionSelector tipa selectores por campo", () => {
    const sel = administracionSelector((s) => s.staff);
    const store = createAdministracionStore({ staff: [{ id: "g1" } as never] });
    expect(sel(store.getState())).toEqual([{ id: "g1" }]);
  });
});
