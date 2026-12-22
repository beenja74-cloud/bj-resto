import { describe, expect, it, vi } from "vitest";

import { createCajaStore, cajaSelector } from "@/modules/caja/store";
import { motorScopeKey } from "@/modules/scope-guard";

const SCOPE_A = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  sucursalId: "22222222-2222-4222-8222-222222222222",
  actorId: "cajero-a",
};

describe("motor caja (Fase 2, dinero protegido)", () => {
  it("factory por scope arranca vacía: sin pagos ni historial de otro scope", () => {
    const store = createCajaStore({ tenantScope: motorScopeKey(SCOPE_A) });
    const s = store.getState();
    expect(s.payments).toEqual([]);
    expect(s.history).toEqual([]);
    expect(s.staffStats).toBeNull();
    expect(s.tenantScope).toBe(motorScopeKey(SCOPE_A));
  });

  it("expone pay/voidPayment del slice sin duplicar reglas: el mock recibe los args tal cual", async () => {
    const pay = vi.fn(async () => null);
    const voidPayment = vi.fn(async () => {});
    const store = createCajaStore({ pay, voidPayment });
    await store.getState().pay("mesa-1", "efectivo", 12345, { tip: 1000 });
    expect(pay).toHaveBeenCalledWith("mesa-1", "efectivo", 12345, { tip: 1000 });
    await store.getState().voidPayment("pago-1", "error de monto");
    expect(voidPayment).toHaveBeenCalledWith("pago-1", "error de monto");
  });

  it("cajaSelector tipa selectores por campo (payments sin arrastrar todo el POS)", () => {
    const sel = cajaSelector((s) => s.payments);
    const store = createCajaStore({ payments: [{ id: "p1" } as never] });
    expect(sel(store.getState())).toEqual([{ id: "p1" }]);
  });

  it("el amount de pay es preview: la fachada no lo presenta como total cobrado", async () => {
    // El slice real recalcula en servidor (pos_checkout); la fachada solo
    // delega. Aquí se verifica que un pay que devuelve null no deja un
    // pago inventado en el estado.
    const store = createCajaStore({ pay: async () => null });
    const result = await store.getState().pay("mesa-9", "tarjeta", 99999);
    expect(result).toBeNull();
    expect(store.getState().payments).toEqual([]);
  });
});
