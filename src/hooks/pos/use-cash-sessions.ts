import { useEffect, useMemo, useState } from "react";

import {
  byExpenseCategory,
  byHour,
  byWaiter,
  movementsOfSession,
  orphanPayments,
  paymentsOfSession,
  summarize,
  voidedPayments,
  activePayments,
  type CashSession,
} from "@/lib/cash";
import { useAuth } from "@/lib/auth-context";
import { needsManualReview } from "@/lib/pos-data";
import { openSessionOf, useCash } from "@/store/cash-store";
import { useAdministracion } from "@/modules/administracion/store";
import { useGarzonaje } from "@/modules/garzonaje/store";

/** Carga de cortes, turno seleccionado y todos los derivados de ese turno. */
export function useCashSessions() {
  const { session } = useAuth();
  const staff = useAdministracion((s) => s.staff);
  const actor = useAdministracion((s) => s.actor);
  const tables = useGarzonaje((s) => s.tables);
  const { sessions, movements, handovers, payments, loading, error, load, subscribe } = useCash();

  useEffect(() => {
    void load();
    return subscribe();
  }, [load, subscribe]);

  const current = openSessionOf(sessions);
  const openTables = useMemo(() => tables.filter((table) => table.status !== "libre"), [tables]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const active: CashSession | null =
    sessions.find((s) => s.id === selectedId) ?? current ?? sessions[0] ?? null;

  const sessionPayments = useMemo(
    () => (active ? paymentsOfSession(payments, active) : []),
    [payments, active],
  );
  const sessionMovements = useMemo(
    () => (active ? movementsOfSession(movements, active) : []),
    [movements, active],
  );
  const sessionHandovers = useMemo(
    () => (active ? handovers.filter((h) => h.sessionId === active.id) : []),
    [handovers, active],
  );
  /** Cobros que no caen en ninguna sesión (caja cerrada al momento del cobro). */
  const huerfanos = useMemo(() => orphanPayments(payments, sessions), [payments, sessions]);
  const summary = summarize(sessionPayments, sessionMovements, active?.openingAmount ?? 0);

  /**
   * Cobros marcados para revisión manual: tarjeta o transferencia tomadas sin
   * conexión. El POS de tarjeta usa su propia señal, así que hay que confirmar
   * el comprobante antes de dar por bueno el cuadre.
   */
  const porRevisar = useMemo(
    () => activePayments(sessionPayments).filter((p) => needsManualReview(p)),
    [sessionPayments],
  );

  /** Cobros anulados del turno: sólo auditoría, no entran en el cuadre. */
  const anulados = useMemo(() => voidedPayments(sessionPayments), [sessionPayments]);

  const waiterRows = useMemo(() => byWaiter(sessionPayments), [sessionPayments]);
  const expenseRows = useMemo(() => byExpenseCategory(sessionMovements), [sessionMovements]);
  const hourRows = useMemo(() => byHour(sessionPayments), [sessionPayments]);
  const peakHour = hourRows.reduce(
    (best, r) => (best && best.ventas >= r.ventas ? best : r),
    hourRows[0],
  );

  return {
    session,
    staff,
    actor,
    sessions,
    loading,
    error,
    active,
    isOpen: active?.status === "abierta",
    setSelectedId,
    sessionPayments,
    sessionMovements,
    sessionHandovers,
    huerfanos,
    openTables,
    summary,
    porRevisar,
    anulados,
    waiterRows,
    expenseRows,
    hourRows,
    peakHour,
  };
}

export type CashSessions = ReturnType<typeof useCashSessions>;
