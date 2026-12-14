import { describe, expect, it } from "vitest";
import {
  cashPortion,
  changeDue,
  newCharge,
  chargesTotal,
  computeTotals,
  dominantMethod,
  pendingAmount,
  type Charge,
} from "@/lib/billing";

const charge = (method: Charge["method"], amount: number): Charge => ({
  id: `${method}-${amount}`,
  method,
  amount,
});

describe("descuentos y propinas", () => {
  it("aplica descuento por porcentaje sobre el subtotal", () => {
    const t = computeTotals(20000, {
      discountMode: "porcentaje",
      discountValue: 10,
      tipMode: "porcentaje",
      tipValue: 10,
      splits: 1,
    });
    expect(t.descuento).toBe(2000);
    expect(t.neto).toBe(18000);
    // La propina se calcula sobre el neto, nunca sobre el subtotal.
    expect(t.propina).toBe(1800);
    expect(t.total).toBe(19800);
  });

  it("nunca descuenta más que el consumo", () => {
    const t = computeTotals(5000, {
      discountMode: "monto",
      discountValue: 999999,
      tipMode: "monto",
      tipValue: 0,
      splits: 1,
    });
    expect(t.descuento).toBe(5000);
    expect(t.neto).toBe(0);
    expect(t.total).toBe(0);
  });

  it("ignora valores negativos de descuento y propina", () => {
    const t = computeTotals(10000, {
      discountMode: "monto",
      discountValue: -500,
      tipMode: "monto",
      tipValue: -300,
      splits: 1,
    });
    expect(t.descuento).toBe(0);
    expect(t.propina).toBe(0);
    expect(t.total).toBe(10000);
  });

  it("divide la cuenta entre comensales redondeando al peso", () => {
    const t = computeTotals(10000, {
      discountMode: "monto",
      discountValue: 0,
      tipMode: "monto",
      tipValue: 0,
      splits: 3,
    });
    expect(t.porPersona).toBe(3333);
  });

  it("trata una división inválida como una sola cuenta", () => {
    const t = computeTotals(9000, {
      discountMode: "monto",
      discountValue: 0,
      tipMode: "monto",
      tipValue: 0,
      splits: 0,
    });
    expect(t.porPersona).toBe(9000);
  });
});

describe("pago mixto", () => {
  const charges = [charge("tarjeta", 12000), charge("efectivo", 5000)];

  it("suma los tramos y calcula lo que falta por asignar", () => {
    expect(chargesTotal(charges)).toBe(17000);
    expect(pendingAmount(20000, charges)).toBe(3000);
    expect(pendingAmount(15000, charges)).toBe(-2000);
  });

  it("aísla el efectivo para calcular el vuelto", () => {
    expect(cashPortion(charges)).toBe(5000);
  });

  it("el método principal es el tramo de mayor monto", () => {
    expect(dominantMethod(charges)).toBe("tarjeta");
    expect(dominantMethod([])).toBe("efectivo");
  });
});

describe("vuelto en efectivo con propina", () => {
  /**
   * Regresión del bug que descuadraba la caja: la propina ya viene dentro de
   * los tramos de pago, así que el vuelto NO debe sumarla otra vez.
   */
  it("no suma la propina al vuelto (neto 20.000 + propina 2.000, paga con 25.000)", () => {
    const totals = computeTotals(20000, {
      discountMode: "monto",
      discountValue: 0,
      tipMode: "porcentaje",
      tipValue: 10,
      splits: 1,
    });
    expect(totals.total).toBe(22000);
    const charges = [charge("efectivo", totals.total)];
    expect(changeDue(25000, charges)).toBe(3000);
  });

  it("sólo descuenta el tramo en efectivo de un pago mixto", () => {
    const charges = [charge("tarjeta", 12000), charge("efectivo", 10000)];
    expect(changeDue(20000, charges)).toBe(10000);
  });

  it("nunca devuelve vuelto negativo ni exige recibido", () => {
    expect(changeDue(5000, [charge("efectivo", 9000)])).toBe(0);
    expect(changeDue(null, [charge("efectivo", 9000)])).toBe(0);
  });

  it("pago justo con propina no genera vuelto", () => {
    expect(changeDue(22000, [charge("efectivo", 22000)])).toBe(0);
  });
});

describe("identificador de tramo de pago", () => {
  it("no repite ids entre tramos del mismo método y monto", () => {
    const ids = new Set(Array.from({ length: 200 }, () => newCharge("efectivo", 1000).id));
    expect(ids.size).toBe(200);
  });
});
