import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { CASH_CLOSED_MSG } from "@/lib/cash-gate";
import { type OrderLine } from "@/lib/pos-data";
import { useGarzonaje } from "@/modules/garzonaje/store";
import { usePedidos } from "@/modules/pedidos/store";

interface Args {
  tableId: string;
  lines: OrderLine[];
  cashOpen: boolean;
}

/** Envío a cocina, confirmación previa y salto a caja. */
export function useOrderSend({ tableId, lines, cashOpen }: Args) {
  const navigate = useNavigate();
  const sendToKitchen = usePedidos((s) => s.sendToKitchen);
  const markToPay = useGarzonaje((s) => s.markToPay);
  const setLinePriority = usePedidos((s) => s.setLinePriority);
  const [confirmSend, setConfirmSend] = useState(false);

  const pending = lines.filter((l) => !l.sent);
  const pendientes = pending.length;

  return {
    pending,
    pendientes,
    confirmSend,
    setConfirmSend,
    setLinePriority: (lineId: string, priority: OrderLine["priority"]) =>
      setLinePriority(tableId, lineId, priority ?? "normal"),
    openConfirm() {
      if (!cashOpen) {
        toast.error(CASH_CLOSED_MSG);
        return;
      }
      if (pendientes === 0) {
        toast.error("No hay líneas nuevas para enviar");
        return;
      }
      setConfirmSend(true);
    },
    async confirm() {
      try {
        const n = await sendToKitchen(tableId);
        toast[n ? "success" : "error"](
          n ? `${n} línea(s) enviadas a cocina` : "No hay líneas nuevas",
        );
        setConfirmSend(false);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Error al enviar a cocina");
      }
    },
    async goToCharge() {
      if (!cashOpen) {
        toast.error(CASH_CLOSED_MSG);
        return;
      }
      if (pendientes > 0 && !window.confirm("Hay líneas sin enviar a cocina. ¿Cobrar igual?"))
        return;
      await markToPay(tableId);
      navigate({ to: "/caja", search: { mesa: tableId } });
    },
  };
}

export type OrderSend = ReturnType<typeof useOrderSend>;
