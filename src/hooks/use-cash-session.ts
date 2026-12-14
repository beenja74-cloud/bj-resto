import { useEffect, useMemo } from "react";

import { movementsOfSession, paymentsOfSession, summarize } from "@/lib/cash";
import type { CashMovement, CashSession, CashSummary } from "@/lib/cash";
import { openSessionOf, useCash } from "@/store/cash-store";

export interface CashSessionState {
  /** Sesión de caja abierta, si la hay. */
  openSession: CashSession | null;
  /** Arqueo del turno abierto (ventas, propinas, efectivo esperado). */
  summary: CashSummary | null;
  /** Últimos movimientos del turno abierto. */
  movements: CashMovement[];
}

/**
 * Carga el store de caja, lo mantiene suscrito y resume el turno abierto.
 * Lo usan tanto la página de caja como el panel de estado de caja.
 */
export function useCashSession(movementLimit = 6): CashSessionState {
  const cash = useCash();
  const { loaded, loading, load, subscribe } = cash;

  useEffect(() => {
    if (!loaded && !loading) void load();
    return subscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openSession = openSessionOf(cash.sessions);
  const summary = useMemo(() => {
    if (!openSession) return null;
    return summarize(
      paymentsOfSession(cash.payments, openSession),
      movementsOfSession(cash.movements, openSession),
      openSession.openingAmount,
    );
  }, [openSession, cash.payments, cash.movements]);

  const movements = openSession
    ? movementsOfSession(cash.movements, openSession).slice(0, movementLimit)
    : [];

  return { openSession, summary, movements };
}
