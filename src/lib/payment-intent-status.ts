export type PaymentIntentStatus =
  "pendiente" | "aprobado" | "rechazado" | "anulado" | "expirado" | string;

const TERMINAL_STATUSES = new Set(["aprobado", "rechazado", "anulado", "expirado"]);

/**
 * Los webhooks pueden llegar duplicados o fuera de orden. Una intención ya
 * resuelta no debe volver a pendiente ni cambiar a otro resultado terminal.
 */
export function canApplyPaymentIntentStatus(
  current: PaymentIntentStatus | null | undefined,
  next: PaymentIntentStatus,
): boolean {
  const actual = String(current ?? "pendiente").toLowerCase();
  const entrante = String(next).toLowerCase();
  if (actual === entrante) return true;
  if (TERMINAL_STATUSES.has(actual)) return false;
  return true;
}
