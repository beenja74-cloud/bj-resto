import { Plus } from "lucide-react";

import { BusyButton } from "@/components/pos/Loaders";
import type { CashMovementForm } from "@/hooks/pos/use-cash-movement";
import { MOVEMENT_LABEL, timeLabel, type CashMovement, type MovementKind } from "@/lib/cash";
import { formatCLP } from "@/lib/pos-data";

import { card, chip, input } from "./styles";

/** Alta de ingresos, retiros y gastos, con el historial del turno. */
export function MovementForm({
  form,
  movements,
}: {
  form: CashMovementForm;
  movements: CashMovement[];
}) {
  return (
    <div className={card}>
      <h2 className="mb-3 font-display text-lg font-semibold">Movimientos de caja</h2>
      <div className="space-y-2">
        <div className="flex gap-2">
          {(["ingreso", "retiro", "gasto"] as MovementKind[]).map((k) => (
            <button
              key={k}
              onClick={() => form.setMovKind(k)}
              className={`${chip} flex-1 ${form.movKind === k ? "bg-ink text-canvas" : "bg-canvas"}`}
            >
              {MOVEMENT_LABEL[k]}
            </button>
          ))}
        </div>
        <input
          value={form.movAmount}
          onChange={(e) => form.setMovAmount(e.target.value.replace(/\D/g, ""))}
          placeholder="Monto"
          inputMode="numeric"
          className={input}
        />
        <input
          value={form.movReason}
          onChange={(e) => form.setMovReason(e.target.value)}
          placeholder="Motivo"
          className={input}
        />
        <BusyButton
          onClick={form.registrar}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold"
        >
          <Plus className="size-4" /> Registrar
        </BusyButton>
      </div>
      <div className="mt-3 space-y-1.5">
        {movements.length === 0 && (
          <p className="text-sm text-ink/50">Sin movimientos en este turno.</p>
        )}
        {movements.map((m) => (
          <div key={m.id} className="flex items-center justify-between text-sm">
            <span className="truncate">
              {timeLabel(m.createdAt)} · {MOVEMENT_LABEL[m.kind]}
              {m.reason ? ` · ${m.reason}` : ""}
            </span>
            <span className="font-display font-bold">
              {m.kind === "ingreso" ? "+" : "−"}
              {formatCLP(m.amount)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
