import { FileDown, FileSpreadsheet, Printer } from "lucide-react";
import { BusyButton } from "@/components/pos/Loaders";
import { RANGE_LABEL, type RangeKey } from "@/lib/finance";
import { chip } from "./styles";
import type { FinanceReport } from "@/hooks/pos/use-finance-report";

export function RangeBar({ r }: { r: FinanceReport }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {(Object.keys(RANGE_LABEL) as RangeKey[])
        .filter((k) => k !== "custom")
        .map((k) => (
          <button
            key={k}
            onClick={() => r.setRange(k)}
            className={`${chip} ${r.range === k ? "bg-ink text-canvas" : "bg-card"}`}
          >
            {RANGE_LABEL[k]}
          </button>
        ))}
      <input
        type="date"
        value={r.custom.from}
        onChange={(e) => {
          const value = e.target.value;
          r.setCustom((c) => ({ ...c, from: value }));
          r.setRange("custom");
        }}
        className={`${chip} bg-card`}
      />
      <input
        type="date"
        value={r.custom.to}
        onChange={(e) => {
          const value = e.target.value;
          r.setCustom((c) => ({ ...c, to: value }));
          r.setRange("custom");
        }}
        className={`${chip} bg-card`}
      />
      <span className="min-w-0 break-words text-[11px] text-ink/50">{r.rangeLabel}</span>
      <div className="ml-0 flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto sm:flex-nowrap">
        <BusyButton busyLabel="…" onClick={r.imprimirReporte} className={`${chip} bg-card`}>
          <Printer className="mr-1 inline size-3.5" /> Imprimir
        </BusyButton>
        <BusyButton busyLabel="…" onClick={r.excel} className={`${chip} bg-card`}>
          <FileSpreadsheet className="mr-1 inline size-3.5" /> CSV
        </BusyButton>
        <BusyButton busyLabel="…" onClick={r.pdf} className={`${chip} bg-card`}>
          <FileDown className="mr-1 inline size-3.5" /> PDF
        </BusyButton>
      </div>
    </div>
  );
}
