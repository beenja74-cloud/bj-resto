import { describe, expect, it } from "vitest";
import {
  difference,
  movementsOfSession,
  orphanPayments,
  paymentsOfSession,
  summarize,
} from "@/lib/cash";
import { T, escenarioTurnoCerrado, makePayment, makeSession } from "@/lib/__fixtures__/cash";

describe("atribución de cobros a un turno cerrado", () => {
  it("incluye los cobros huérfanos dentro de la ventana del turno", () => {
    const { session, payments } = escenarioTurnoCerrado();
    const ids = paymentsOfSession(payments, session).map((p) => p.id);
    expect(ids).toEqual(["p-linked", "p-orphan-in"]);
  });

  it("no roba cobros de otras sesiones", () => {
    const session = makeSession();
    const ajeno = makePayment({ id: "p-otra", sessionId: "ses-2", createdAt: T.medio });
    expect(paymentsOfSession([ajeno], session)).toHaveLength(0);
  });

  it("incluye movimientos huérfanos de la ventana", () => {
    const { session, movements } = escenarioTurnoCerrado();
    expect(movementsOfSession(movements, session).map((m) => m.id)).toEqual([
      "mov-1",
      "m-orphan-in",
    ]);
  });

  it("un turno abierto usa 'ahora' como fin de ventana", () => {
    const abierta = makeSession({ id: "ses-live", status: "abierta", closedAt: null });
    const reciente = makePayment({
      id: "p-live",
      sessionId: null,
      createdAt: new Date().toISOString(),
    });
    expect(paymentsOfSession([reciente], abierta)).toHaveLength(1);
  });
});

describe("cobros fuera de sesión (huérfanos)", () => {
  it("lista solo los que no caen en ningún turno", () => {
    const { session, payments } = escenarioTurnoCerrado();
    const ids = orphanPayments(payments, [session]).map((p) => p.id);
    expect(ids.sort()).toEqual(["p-orphan-out", "p-orphan-pre"]);
  });

  it("deja de reportarlos si otro turno cubre esa hora", () => {
    const { session, payments } = escenarioTurnoCerrado();
    const nocturno = makeSession({
      id: "ses-2",
      openedAt: "2026-08-30T01:00:00.000Z",
      closedAt: "2026-08-30T03:00:00.000Z",
    });
    const madrugada = makeSession({
      id: "ses-0",
      openedAt: "2026-08-29T16:00:00.000Z",
      closedAt: T.abre,
    });
    expect(orphanPayments(payments, [madrugada, session, nocturno])).toHaveLength(0);
  });
});

describe("el promedio nunca queda en 0 por datos huérfanos", () => {
  it("ticket promedio > 0 aunque los cobros no tengan cash_session_id", () => {
    const { session, payments, movements } = escenarioTurnoCerrado();
    const sinSesion = payments.map((p) => ({ ...p, sessionId: null }));
    const delTurno = paymentsOfSession(sinSesion, session);
    const resumen = summarize(
      delTurno,
      movementsOfSession(movements, session),
      session.openingAmount,
    );

    expect(resumen.cobros).toBeGreaterThan(0);
    expect(resumen.ventas).toBeGreaterThan(0);
    expect(resumen.ticketPromedio).toBeGreaterThan(0);
    expect(resumen.ticketPromedio).toBe(Math.round(resumen.ventas / resumen.cobros));
  });

  it("filtrar solo por id daría 0, la ventana horaria lo evita", () => {
    const { session, payments } = escenarioTurnoCerrado();
    const sinSesion = payments.map((p) => ({ ...p, sessionId: null }));
    const soloPorId = sinSesion.filter((p) => p.sessionId === session.id);
    expect(summarize(soloPorId, [], session.openingAmount).ticketPromedio).toBe(0);
    expect(
      summarize(paymentsOfSession(sinSesion, session), [], session.openingAmount).ticketPromedio,
    ).toBeGreaterThan(0);
  });

  it("ningún cobro del día se pierde: turno + huérfanos = total", () => {
    const { session, payments } = escenarioTurnoCerrado();
    const delTurno = paymentsOfSession(payments, session);
    const fuera = orphanPayments(payments, [session]);
    const suma = summarize(delTurno, [], 0).ventas + summarize(fuera, [], 0).ventas;
    expect(suma).toBe(payments.reduce((s, p) => s + p.amount, 0));
    expect(delTurno.length + fuera.length).toBe(payments.length);
  });

  it("sin cobros el promedio es 0 y el esperado es solo el fondo inicial", () => {
    const resumen = summarize([], [], 20000);
    expect(resumen.ticketPromedio).toBe(0);
    expect(resumen.efectivoEsperado).toBe(20000);
    expect(difference(20000, resumen.efectivoEsperado)).toBe(0);
  });
});
