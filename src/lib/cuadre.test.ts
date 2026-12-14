/* ============================================================
 * Pruebas de regresión del cuadre de caja:
 *  - pago mixto repartido por tramos reales
 *  - tramos incompletos/descuadrados (el resto va al medio principal)
 *  - cobros anulados (sólo auditoría)
 *  - retiros y gastos contra el efectivo esperado
 * ========================================================== */
import { describe, expect, it } from "vitest";
import {
  activePayments,
  byWaiter,
  difference,
  isVoided,
  paymentLegs,
  summarize,
  voidedPayments,
} from "@/lib/cash";
import {
  makeMixedPayment,
  makeMovement,
  makePayment,
  makeVoidedPayment,
} from "@/lib/__fixtures__/cash";

describe("pago mixto en el cuadre", () => {
  it("reparte $12.000 tarjeta + $5.000 efectivo por sus tramos reales", () => {
    const r = summarize([makeMixedPayment()], [], 0);
    expect(r.porMetodo.tarjeta).toBe(12000);
    expect(r.porMetodo.efectivo).toBe(5000);
    expect(r.ventas).toBe(17000);
    expect(r.efectivoEsperado).toBe(5000);
  });

  it("antes el total caía en el medio principal: el efectivo quedaba corto $5.000", () => {
    const p = makeMixedPayment();
    const viejo = { efectivo: 0, tarjeta: p.amount };
    expect(paymentLegs(p).efectivo - viejo.efectivo).toBe(5000);
  });

  it("sin desglose, todo el cobro va a su método", () => {
    const legs = paymentLegs(makePayment({ amount: 9000, breakdown: [] }));
    expect(legs).toEqual({ efectivo: 9000, tarjeta: 0, transferencia: 0 });
  });

  it("tramos incompletos: el resto se atribuye al método principal", () => {
    const p = makeMixedPayment({
      amount: 20000,
      breakdown: [{ method: "efectivo", amount: 5000 }],
    });
    const legs = paymentLegs(p);
    expect(legs.efectivo).toBe(5000);
    expect(legs.tarjeta).toBe(15000);
    expect(legs.efectivo + legs.tarjeta + legs.transferencia).toBe(p.amount);
  });

  it("tramos pasados de monto: el exceso se descuenta del método principal", () => {
    const p = makeMixedPayment({
      amount: 15000,
      breakdown: [
        { method: "tarjeta", amount: 12000 },
        { method: "efectivo", amount: 5000 },
      ],
    });
    const legs = paymentLegs(p);
    expect(legs.tarjeta).toBe(10000);
    expect(legs.efectivo).toBe(5000);
    expect(legs.tarjeta + legs.efectivo).toBe(15000);
  });

  it("ignora medios desconocidos y no pierde plata", () => {
    const p = makeMixedPayment({
      amount: 10000,
      breakdown: [
        { method: "cripto", amount: 4000 },
        { method: "efectivo", amount: 6000 },
      ],
    });
    const legs = paymentLegs(p);
    expect(legs.efectivo).toBe(6000);
    expect(legs.tarjeta).toBe(4000);
  });

  it("la suma de los tramos siempre cuadra con el total de ventas", () => {
    const pagos = [makeMixedPayment(), makePayment({ id: "p2", amount: 8000, tip: 0 })];
    const r = summarize(pagos, [], 0);
    expect(r.porMetodo.efectivo + r.porMetodo.tarjeta + r.porMetodo.transferencia).toBe(r.ventas);
  });
});

describe("cobros anulados", () => {
  const anulado = makeVoidedPayment();
  const vigente = makePayment({ id: "p-ok", amount: 10000, tip: 1000, guests: 2 });

  it("no suman ventas, propinas, comensales ni ticket promedio", () => {
    const r = summarize([vigente, anulado], [], 0);
    expect(r.ventas).toBe(10000);
    expect(r.propinas).toBe(1000);
    expect(r.comensales).toBe(2);
    expect(r.cobros).toBe(1);
    expect(r.ticketPromedio).toBe(10000);
  });

  it("no inflan el efectivo esperado del corte", () => {
    const r = summarize([vigente, anulado], [], 20000);
    expect(r.efectivoEsperado).toBe(30000);
  });

  it("no cuentan en las métricas por garzón", () => {
    const filas = byWaiter([vigente, anulado]);
    expect(filas).toHaveLength(1);
    expect(filas[0]!.ventas).toBe(10000);
    expect(filas[0]!.cobros).toBe(1);
  });

  it("siguen disponibles para auditoría", () => {
    expect(isVoided(anulado)).toBe(true);
    expect(voidedPayments([vigente, anulado]).map((p) => p.id)).toEqual(["p-anulado"]);
    expect(activePayments([vigente, anulado]).map((p) => p.id)).toEqual(["p-ok"]);
  });

  it("un mixto anulado tampoco afecta al efectivo esperado", () => {
    const mixtoAnulado = makeMixedPayment({
      id: "p-mix-anulado",
      voidedAt: "2026-08-29T21:00:00Z",
    });
    const r = summarize([mixtoAnulado], [], 10000);
    expect(r.porMetodo.efectivo).toBe(0);
    expect(r.efectivoEsperado).toBe(10000);
  });
});

describe("retiros, gastos e ingresos", () => {
  it("el efectivo esperado descuenta retiros y gastos y suma ingresos", () => {
    const r = summarize(
      [makeMixedPayment(), makePayment({ id: "p-cash", amount: 10000 })],
      [
        makeMovement({ id: "m1", kind: "ingreso", amount: 4000 }),
        makeMovement({ id: "m2", kind: "retiro", amount: 3000 }),
        makeMovement({ id: "m3", kind: "gasto", amount: 2000 }),
      ],
      20000,
    );
    // fondo 20.000 + efectivo (5.000 mixto + 10.000) + 4.000 − 5.000
    expect(r.ingresos).toBe(4000);
    expect(r.retiros).toBe(5000);
    expect(r.efectivoEsperado).toBe(34000);
    expect(r.esperado.tarjeta).toBe(12000);
    expect(difference(34000, r.efectivoEsperado)).toBe(0);
  });

  it("los movimientos no tocan lo esperado en tarjeta ni transferencia", () => {
    const r = summarize([makeMixedPayment()], [makeMovement({ kind: "gasto", amount: 9000 })], 0);
    expect(r.esperado.tarjeta).toBe(12000);
    expect(r.esperado.transferencia).toBe(0);
    expect(r.efectivoEsperado).toBe(-4000);
  });
});
