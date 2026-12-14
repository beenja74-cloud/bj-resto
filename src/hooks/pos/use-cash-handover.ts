import { useState } from "react";
import { toast } from "sonner";

import type { StaffMember } from "@/lib/pos-data";
import { useCash } from "@/store/cash-store";
import type { PosActor } from "@/store/pos/types";

/** Traspaso de turno: quién recibe, efectivo contado y notas. */
export function useCashHandover(actor: PosActor | null, staff: StaffMember[]) {
  const [toStaff, setToStaff] = useState("");
  const [handCash, setHandCash] = useState("");
  const [handNotes, setHandNotes] = useState("");

  return {
    toStaff,
    setToStaff,
    handCash,
    setHandCash,
    handNotes,
    setHandNotes,
    async traspasar() {
      if (!toStaff) {
        toast.error("Elige a quién recibe el turno");
        return;
      }
      const target = staff.find((s) => s.id === toStaff);
      try {
        await useCash.getState().handover(actor, {
          toStaffId: target?.id ?? null,
          toStaffName: target?.name ?? toStaff,
          countedCash: Number(handCash || 0),
          notes: handNotes,
        });
        setHandCash("");
        setHandNotes("");
        toast.success(`Turno traspasado a ${target?.name ?? "—"}`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "No se pudo traspasar el turno");
      }
    },
  };
}

export type CashHandoverForm = ReturnType<typeof useCashHandover>;
