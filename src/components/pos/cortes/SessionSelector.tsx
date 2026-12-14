import type { CashClose } from "@/hooks/pos/use-cash-close";
import type { CashSessions } from "@/hooks/pos/use-cash-sessions";
import { dateTimeLabel } from "@/lib/cash";

import { ExportButtons } from "./ExportButtons";
import { chip } from "./styles";

/** Estado del turno, selector de corte y botones de exportación. */
export function SessionSelector({ data, close }: { data: CashSessions; close: CashClose }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className={`${chip} ${data.isOpen ? "bg-lime/40" : "bg-canvas"}`}>
        {data.isOpen ? "Caja abierta" : "Caja cerrada"}
      </span>
      <select
        value={data.active?.id ?? ""}
        onChange={(e) => data.setSelectedId(e.target.value)}
        className="rounded-xl border-2 border-ink bg-card px-3 py-1.5 text-sm font-semibold"
      >
        {data.sessions.length === 0 && <option value="">Sin cortes registrados</option>}
        {data.sessions.map((s) => (
          <option key={s.id} value={s.id}>
            {dateTimeLabel(s.openedAt)} · {s.status === "abierta" ? "abierta" : "cerrada"} ·{" "}
            {s.openedByName ?? "—"}
          </option>
        ))}
      </select>
      <ExportButtons data={data} close={close} />
    </div>
  );
}
