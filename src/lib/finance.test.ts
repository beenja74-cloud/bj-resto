import { describe, expect, it } from "vitest";
import {
  DEFAULT_FINANCE_SETTINGS,
  byDay,
  computeKpis,
  periodOf,
  type FinanceSettings,
} from "@/lib/finance";
import { dayKey } from "@/lib/pos-data";
import type { CashMovement, CashPayment } from "@/lib/cash";

function pago(createdAt: string, amount: number, tip = 0): CashPayment {
  return {
    id: `p-${createdAt}-${amount}`,
    ticket: "T-1",
    tableCode: "M1",
    method: "efectivo",
    amount,
    tip,
    guests: 2,
    waiterName: "Ana",
    cashierName: "Ana",
    createdAt,
    sessionId: null,
  };
}

/** Fecha local de hoy a la hora indicada (respeta el horario del local). */
function hoyA(hora: number, minuto = 0): Date {
  const d = new Date();
  d.setHours(hora, minuto, 0, 0);
  return d;
}

describe("serie diaria", () => {
  it("atribuye un cobro de la noche al día del local, no al UTC", () => {
    const noche = hoyA(22, 30);
    const rows = byDay([pago(noche.toISOString(), 12000, 2000)], {}, periodOf("hoy"));
    const hoy = rows.find((r) => r.key === dayKey(noche));
    expect(hoy).toBeDefined();
    expect(hoy?.cobros).toBe(1);
    // Ventas = total cobrado menos propina.
    expect(hoy?.ventas).toBe(10000);
    expect(hoy?.propinas).toBe(2000);
  });

  it("no cuenta cobros fuera del periodo", () => {
    const antiguo = new Date(Date.now() - 10 * 86400000);
    const rows = byDay([pago(antiguo.toISOString(), 9000)], {}, periodOf("hoy"));
    expect(rows.reduce((s, r) => s + r.cobros, 0)).toBe(0);
  });

  it("cubre un día por cada fecha del periodo", () => {
    const rows = byDay([], {}, periodOf("7d"));
    expect(rows).toHaveLength(7);
    expect(new Set(rows.map((r) => r.key)).size).toBe(7);
  });
});

/* --------------------------------------------------------------- KPIs */

function movimiento(kind: CashMovement["kind"], amount: number): CashMovement {
  return {
    id: `m-${kind}-${amount}`,
    sessionId: null,
    kind,
    amount,
    reason: null,
    staffName: null,
    createdAt: new Date().toISOString(),
  };
}

const SETTINGS: FinanceSettings = {
  ...DEFAULT_FINANCE_SETTINGS,
  vatRate: 19,
  cardFee: 2,
  transferFee: 1,
  tipShare: 100,
  fixedMonthlyCost: 0,
};

describe("computeKpis · corte de IVA y comisiones", () => {
  const periodo = periodOf("hoy");

  it("separa propina, saca el IVA de la venta y cobra comisión por método", () => {
    const pagos = [
      { ...pago(new Date().toISOString(), 119000, 19000), method: "tarjeta" as const },
      { ...pago(new Date().toISOString(), 50000, 0), method: "transferencia" as const },
    ];
    const k = computeKpis(pagos, [], SETTINGS, {}, periodo);
    expect(k.cobrado).toBe(169000);
    expect(k.propinas).toBe(19000);
    // Venta del local = cobrado - propina.
    expect(k.ventas).toBe(150000);
    // Neto sin IVA y su diferencia; nunca deben desalinearse.
    expect(k.neto).toBe(Math.round(150000 / 1.19));
    expect(k.neto + k.iva).toBe(k.ventas);
    // Comisión: 2% de la tarjeta (sobre el monto cobrado) + 1% de la transferencia.
    expect(k.comisiones).toBe(Math.round(119000 * 0.02) + Math.round(50000 * 0.01));
  });

  it("con IVA 0 el neto es la venta completa", () => {
    const k = computeKpis(
      [pago(new Date().toISOString(), 10000, 0)],
      [],
      { ...SETTINGS, vatRate: 0 },
      {},
      periodo,
    );
    expect(k.neto).toBe(10000);
    expect(k.iva).toBe(0);
  });

  it("sin cobros no divide por cero", () => {
    const k = computeKpis([], [], SETTINGS, {}, periodo);
    expect(k.cobros).toBe(0);
    expect(k.neto).toBe(0);
    expect(k.iva).toBe(0);
    expect(k.ticketPromedio).toBe(0);
    expect(k.ventaPorComensal).toBe(0);
    expect(k.margenPct).toBe(0);
    expect(k.utilidadPct).toBe(0);
    expect(Number.isFinite(k.utilidad)).toBe(true);
  });

  it("neto 0 (cobro que es sólo propina) no rompe márgenes", () => {
    const k = computeKpis([pago(new Date().toISOString(), 3000, 3000)], [], SETTINGS, {}, periodo);
    expect(k.ventas).toBe(0);
    expect(k.neto).toBe(0);
    expect(k.iva).toBe(0);
    expect(k.margenPct).toBe(0);
    expect(k.utilidadPct).toBe(0);
    expect(k.propinaEquipo).toBe(3000);
  });

  it("pagos sin items dejan el costo de mercadería en cero", () => {
    const k = computeKpis(
      [pago(new Date().toISOString(), 20000, 0)],
      [],
      SETTINGS,
      { "pizza margarita": 3000 },
      periodo,
    );
    expect(k.cogs).toBe(0);
    expect(k.margenBruto).toBe(k.neto);
  });

  it("descuenta gastos y costos fijos, e ignora retiros e ingresos en la utilidad", () => {
    const k = computeKpis(
      [pago(new Date().toISOString(), 119000, 0)],
      [movimiento("gasto", 10000), movimiento("retiro", 50000), movimiento("ingreso", 7000)],
      { ...SETTINGS, cardFee: 0, transferFee: 0, fixedMonthlyCost: 300000 },
      {},
      periodo,
    );
    expect(k.gastos).toBe(10000);
    expect(k.retiros).toBe(50000);
    expect(k.ingresos).toBe(7000);
    expect(k.costosFijos).toBe(Math.round((300000 / 30) * periodo.days));
    expect(k.utilidad).toBe(k.margenBruto - k.comisiones - k.gastos - k.costosFijos);
  });
});
