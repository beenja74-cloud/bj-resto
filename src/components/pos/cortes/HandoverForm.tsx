import { ArrowLeftRight } from "lucide-react";

import { BusyButton } from "@/components/pos/Loaders";
import type { CashHandoverForm } from "@/hooks/pos/use-cash-handover";
import { differenceLabel, timeLabel, type ShiftHandover } from "@/lib/cash";
import { formatCLP, type StaffMember } from "@/lib/pos-data";

import { card, input } from "./styles";

/** Traspaso de turno y su historial dentro del corte. */
export function HandoverForm({
  form,
  staff,
  handovers,
}: {
  form: CashHandoverForm;
  staff: StaffMember[];
  handovers: ShiftHandover[];
}) {
  return (
    <div className={card}>
      <h2 className="mb-3 font-display text-lg font-semibold">Cambio de turno</h2>
      <div className="space-y-2">
        <select
          value={form.toStaff}
          onChange={(e) => form.setToStaff(e.target.value)}
          className={input}
        >
          <option value="">Recibe el turno…</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input
          value={form.handCash}
          onChange={(e) => form.setHandCash(e.target.value.replace(/\D/g, ""))}
          placeholder="Efectivo contado al traspasar"
          inputMode="numeric"
          className={input}
        />
        <input
          value={form.handNotes}
          onChange={(e) => form.setHandNotes(e.target.value)}
          placeholder="Notas del traspaso"
          className={input}
        />
        <BusyButton
          onClick={form.traspasar}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-butter/60 px-3 py-2 text-sm font-semibold"
        >
          <ArrowLeftRight className="size-4" /> Traspasar turno
        </BusyButton>
      </div>
      <div className="mt-3 space-y-1.5">
        {handovers.length === 0 && (
          <p className="text-sm text-ink/50">Sin cambios de turno en este corte.</p>
        )}
        {handovers.map((h) => (
          <div key={h.id} className="text-sm">
            <p className="font-semibold">
              {timeLabel(h.createdAt)} · {h.fromStaffName ?? "—"} → {h.toStaffName ?? "—"}
            </p>
            <p className="text-[11px] text-ink/60">
              Contado {formatCLP(h.countedCash)} · esperado {formatCLP(h.expectedCash)} ·{" "}
              {differenceLabel(h.difference)} {formatCLP(Math.abs(h.difference))}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
