import { FileDown, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";

import { BusyButton } from "@/components/pos/Loaders";
import type { CashClose } from "@/hooks/pos/use-cash-close";
import type { CashSessions } from "@/hooks/pos/use-cash-sessions";
import { exportCashPdf, exportCashXlsx, type CashExportArgs } from "@/lib/cash-export";

interface Props {
  data: CashSessions;
  close: CashClose;
}

/** Descarga del corte en CSV o PDF con los datos del turno visible. */
export function ExportButtons({ data, close }: Props) {
  function args(): CashExportArgs | null {
    if (!data.active) return null;
    return {
      active: data.active,
      summary: data.summary,
      shown: close.shown,
      diffTotal: close.diffTotal,
      payments: data.sessionPayments,
      movements: data.sessionMovements,
      handovers: data.sessionHandovers,
      waiterRows: data.waiterRows,
      expenseRows: data.expenseRows,
      hourRows: data.hourRows,
      denoms: close.denoms,
      actorName: data.session?.name ?? null,
    };
  }

  return (
    <div className="ml-auto flex gap-2">
      <BusyButton
        busyLabel="CSV…"
        disabled={!data.active}
        onClick={async () => {
          const a = args();
          if (!a) return;
          await exportCashXlsx(a);
          toast.success("CSV descargado");
        }}
        className="flex items-center gap-2 rounded-xl border-2 border-ink bg-lime/40 px-3 py-2 text-sm font-semibold disabled:opacity-40"
      >
        <FileSpreadsheet className="size-4" /> CSV
      </BusyButton>
      <BusyButton
        busyLabel="PDF…"
        disabled={!data.active}
        onClick={async () => {
          const a = args();
          if (!a) return;
          await exportCashPdf(a);
          toast.success("PDF descargado");
        }}
        className="flex items-center gap-2 rounded-xl border-2 border-ink bg-butter/60 px-3 py-2 text-sm font-semibold disabled:opacity-40"
      >
        <FileDown className="size-4" /> PDF
      </BusyButton>
    </div>
  );
}
