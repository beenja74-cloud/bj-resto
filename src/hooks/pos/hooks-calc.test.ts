import { describe, expect, it } from "vitest";

import type { CashPayment, CashSession } from "@/lib/cash";
import {
  buildClosingNotes,
  closedAmounts,
  countedAmounts,
  differenceTotal,
} from "@/lib/cash-close";
import { goalProgress, previousPeriod } from "./use-finance-report";
import { nextViews } from "@/lib/staff-views";

function payment(over: Partial<CashPayment>): CashPayment {
  return {
    id: "p1",
    ticket: "T-1",
    tableCode: "M3",
    method: "tarjeta",
    amount: 12000,
    tip: 0,
    guests: 2,
    waiterName: "Ana",
    cashierName: "Ana",
    createdAt: new Date("2026-01-10T12:00:00Z").toISOString(),
    sessionId: null,
    ...over,
  };
}

describe("caja — cálculo de cierre", () => {
  it("usa el arqueo por denominaciones por sobre el efectivo tecleado", () => {
    const counted = countedAmounts({
      denoms: { 10000: 2, 1000: 3 },
      cash: "5000",
      card: "8000",
      transfer: "",
    });
    expect(counted).toEqual({ efectivo: 23000, tarjeta: 8000, transferencia: 0 });
  });

  it("cae al monto tecleado cuando no hay arqueo", () => {
    expect(countedAmounts({ denoms: {}, cash: "5000", card: "", transfer: "2500" })).toEqual({
      efectivo: 5000,
      tarjeta: 0,
      transferencia: 2500,
    });
  });

  it("lee los montos guardados de un turno cerrado", () => {
    const session = {
      countedCash: 40000,
      countedCard: 15000,
      countedTransfer: null,
    } as CashSession;
    expect(closedAmounts(session)).toEqual({
      efectivo: 40000,
      tarjeta: 15000,
      transferencia: 0,
    });
    expect(closedAmounts(null)).toEqual({ efectivo: 0, tarjeta: 0, transferencia: 0 });
  });

  it("suma las diferencias de los tres métodos (faltantes y sobrantes)", () => {
    const diff = differenceTotal(
      { efectivo: 48000, tarjeta: 20000, transferencia: 5000 },
      { efectivo: 50000, tarjeta: 19000, transferencia: 5000 },
    );
    expect(diff).toBe(-1000);
  });

  it("arma las notas con comentario, arqueo y cobros por revisar", () => {
    const notes = buildClosingNotes({
      notes: "  turno tranquilo  ",
      denoms: { 10000: 1, 500: 2 },
      porRevisar: [payment({ id: "p9", tableCode: "M5", amount: 9000 })],
    });
    expect(notes.startsWith("turno tranquilo | Arqueo: 1×")).toBe(true);
    expect(notes).toContain("Revisión manual: 1 cobro(s)");
    expect(notes).toContain("mesa M5");
  });

  it("omite las partes vacías de las notas", () => {
    expect(buildClosingNotes({ notes: "", denoms: {}, porRevisar: [] })).toBe("");
  });
});

describe("finanzas — periodo y metas", () => {
  it("el periodo anterior tiene el mismo largo y termina antes del actual", () => {
    const period = {
      from: new Date("2026-01-10T00:00:00Z"),
      to: new Date("2026-01-12T00:00:00Z"),
      days: 3,
    };
    const prev = previousPeriod(period);
    expect(prev.to.getTime()).toBe(period.from.getTime() - 1);
    expect(prev.to.getTime() - prev.from.getTime()).toBe(
      period.to.getTime() - period.from.getTime(),
    );
    expect(prev.days).toBe(3);
  });

  it("el avance de meta se acota entre 0 y 100", () => {
    expect(goalProgress(50, 200)).toBe(25);
    expect(goalProgress(500, 200)).toBe(100);
    expect(goalProgress(500, 0)).toBe(0);
  });
});

describe("admin — vistas del personal", () => {
  it("agrega una vista nueva", () => {
    expect(nextViews(["menu"], "cocina")).toEqual(["menu", "cocina"]);
  });

  it("quita la vista si ya estaba", () => {
    expect(nextViews(["menu", "cocina"], "cocina")).toEqual(["menu"]);
  });

  it("caja y caja_propia son excluyentes", () => {
    expect(nextViews(["caja"], "caja_propia")).toEqual(["caja_propia"]);
    expect(nextViews(["caja_propia", "menu"], "caja")).toEqual(["menu", "caja"]);
  });
});
