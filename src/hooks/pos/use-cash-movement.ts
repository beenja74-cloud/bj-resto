import { useState } from "react";
import { toast } from "sonner";

import { MOVEMENT_LABEL, type MovementKind } from "@/lib/cash";
import { useCash } from "@/store/cash-store";
import type { PosActor } from "@/store/pos/types";

/** Registro de retiros, ingresos y gastos del turno. */
export function useCashMovement(actor: PosActor | null) {
  const [movKind, setMovKind] = useState<MovementKind>("retiro");
  const [movAmount, setMovAmount] = useState("");
  const [movReason, setMovReason] = useState("");

  return {
    movKind,
    setMovKind,
    movAmount,
    setMovAmount,
    movReason,
    setMovReason,
    async registrar() {
      if (!Number(movAmount)) {
        toast.error("Indica un monto");
        return;
      }
      try {
        await useCash.getState().addMovement(actor, {
          kind: movKind,
          amount: Number(movAmount),
          reason: movReason,
        });
        setMovAmount("");
        setMovReason("");
        toast.success(`${MOVEMENT_LABEL[movKind]} registrado`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "No se pudo registrar");
      }
    },
  };
}

export type CashMovementForm = ReturnType<typeof useCashMovement>;
