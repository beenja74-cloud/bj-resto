/* Fixtures de caja para pruebas: turnos cerrados y cobros fuera de sesión. */
import type { CashMovement, CashPayment, CashSession, PaymentMethod } from "@/lib/cash";

export const T = {
  /** 2026-08-29 18:00 UTC */
  abre: "2026-08-29T18:00:00.000Z",
  medio: "2026-08-29T20:30:00.000Z",
  cierra: "2026-08-29T23:00:00.000Z",
  /** Cobro hecho con la caja cerrada. */
  fueraDeTurno: "2026-08-30T01:31:00.000Z",
  antesDeAbrir: "2026-08-29T16:10:00.000Z",
};

export function makeSession(over: Partial<CashSession> = {}): CashSession {
  return {
    id: "ses-1",
    openedAt: T.abre,
    openedBy: "staff-1",
    openedByName: "Ana",
    openingAmount: 20000,
    closedAt: T.cierra,
    closedByName: "Ana",
    countedCash: null,
    countedCard: null,
    countedTransfer: null,
    notes: null,
    status: "cerrada",
    ...over,
  };
}

export function makePayment(over: Partial<CashPayment> = {}): CashPayment {
  return {
    id: "pay-1",
    ticket: "T-001",
    tableCode: "M1",
    method: "efectivo" as PaymentMethod,
    amount: 15000,
    tip: 1500,
    guests: 2,
    waiterName: "Ana",
    cashierName: "Ana",
    createdAt: T.medio,
    sessionId: "ses-1",
    ...over,
  };
}

export function makeMovement(over: Partial<CashMovement> = {}): CashMovement {
  return {
    id: "mov-1",
    sessionId: "ses-1",
    kind: "ingreso",
    amount: 5000,
    reason: "fondo extra",
    staffName: "Ana",
    createdAt: T.medio,
    ...over,
  };
}

/** Cobro mixto: tarjeta + efectivo en un mismo cobro. */
export function makeMixedPayment(over: Partial<CashPayment> = {}): CashPayment {
  return makePayment({
    id: "p-mixto",
    method: "tarjeta",
    amount: 17000,
    tip: 0,
    breakdown: [
      { method: "tarjeta", amount: 12000 },
      { method: "efectivo", amount: 5000 },
    ],
    ...over,
  });
}

/** Cobro anulado (queda sólo para auditoría). */
export function makeVoidedPayment(over: Partial<CashPayment> = {}): CashPayment {
  return makePayment({
    id: "p-anulado",
    amount: 30000,
    tip: 3000,
    guests: 4,
    voidedAt: T.medio,
    voidReason: "cobro duplicado",
    voidedByName: "Ana",
    ...over,
  });
}

/** Turno cerrado con cobros ligados, cobros huérfanos dentro de la ventana y uno fuera. */
export function escenarioTurnoCerrado() {
  const session = makeSession();
  const payments: CashPayment[] = [
    makePayment({ id: "p-linked", amount: 12000 }),
    // huérfano pero dentro de la ventana del turno
    makePayment({ id: "p-orphan-in", sessionId: null, amount: 8000, method: "tarjeta" }),
    // huérfano fuera de cualquier turno (caja cerrada)
    makePayment({
      id: "p-orphan-out",
      sessionId: null,
      amount: 9500,
      createdAt: T.fueraDeTurno,
    }),
    // huérfano previo a la apertura
    makePayment({ id: "p-orphan-pre", sessionId: null, amount: 4000, createdAt: T.antesDeAbrir }),
  ];
  const movements: CashMovement[] = [
    makeMovement(),
    makeMovement({ id: "m-orphan-in", sessionId: null, kind: "gasto", amount: 2000 }),
  ];
  return { session, payments, movements };
}
