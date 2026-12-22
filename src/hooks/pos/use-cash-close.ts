import { useState } from "react";
import { toast } from "sonner";

import {
  denominationTotal,
  type CashPayment,
  type CashSession,
  type DenominationCount,
  type summarize,
} from "@/lib/cash";
import {
  buildClosingNotes,
  closedAmounts,
  countedAmounts,
  differenceTotal,
} from "@/lib/cash-close";
import { useCash } from "@/store/cash-store";
import { useGarzonaje, type GarzonajeState } from "@/modules/garzonaje/store";
import type { PosActor } from "@/store/pos/types";

interface Args {
  actor: PosActor | null;
  active: CashSession | null;
  summary: ReturnType<typeof summarize>;
  porRevisar: CashPayment[];
  openTables: GarzonajeState["tables"];
}

/**
 * Apertura y cierre del turno: fondo inicial, arqueo por denominaciones,
 * montos contados y diferencias contra lo esperado.
 */
export function useCashClose({ actor, active, summary, porRevisar, openTables }: Args) {
  const freeTable = useGarzonaje((s) => s.freeTable);
  const [opening, setOpening] = useState("50000");
  const [countCash, setCountCash] = useState("");
  const [countCard, setCountCard] = useState("");
  const [countTransfer, setCountTransfer] = useState("");
  const [closeNotes, setCloseNotes] = useState("");
  /** Arqueo físico por billete/moneda; manda sobre el monto tecleado. */
  const [denoms, setDenoms] = useState<DenominationCount>({});
  const [confirmClose, setConfirmClose] = useState(false);

  const isOpen = active?.status === "abierta";
  const denomTotal = denominationTotal(denoms);
  const usaArqueo = denomTotal > 0;
  const counted = countedAmounts({
    denoms,
    cash: countCash,
    card: countCard,
    transfer: countTransfer,
  });
  const shown = isOpen ? counted : closedAmounts(active);
  const diffTotal = differenceTotal(shown, summary.esperado);

  /** Deja el detalle del arqueo dentro de las notas del cierre. */
  function closingNotes(): string {
    return buildClosingNotes({ notes: closeNotes, denoms, porRevisar });
  }

  return {
    opening,
    setOpening,
    countCash,
    setCountCash,
    countCard,
    setCountCard,
    countTransfer,
    setCountTransfer,
    closeNotes,
    setCloseNotes,
    denoms,
    setDenoms,
    denomTotal,
    usaArqueo,
    counted,
    shown,
    diffTotal,
    confirmClose,
    setConfirmClose,
    closingNotes,
    openTables,
    async liberarMesa(tableId: string) {
      await freeTable(tableId, "Mesa abierta al intentar cerrar la caja");
    },
    async liberarMesasAbiertas() {
      for (const table of openTables) {
        await freeTable(table.id, "Mesa abierta al intentar cerrar la caja");
      }
    },
    async abrir() {
      try {
        await useCash.getState().openSession(actor, Number(opening || 0));
        toast.success("Caja abierta");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "No se pudo abrir la caja");
      }
    },
    async cerrar() {
      setConfirmClose(false);
      try {
        await useCash.getState().closeSession(actor, {
          cash: counted.efectivo,
          card: counted.tarjeta,
          transfer: counted.transferencia,
          notes: closingNotes(),
        });
        setCountCash("");
        setCountCard("");
        setCountTransfer("");
        setCloseNotes("");
        setDenoms({});
        toast.success("Corte de caja cerrado");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "No se pudo cerrar la caja");
      }
    },
  };
}

export type CashClose = ReturnType<typeof useCashClose>;
