import { BusyButton } from "@/components/pos/Loaders";
import { Modal } from "@/components/pos/Modal";
import type { CashClose } from "@/hooks/pos/use-cash-close";
import { METHODS, difference, differenceLabel, timeLabel, type CashPayment } from "@/lib/cash";
import { formatCLP } from "@/lib/pos-data";

interface Props {
  close: CashClose;
  esperado: Record<"efectivo" | "tarjeta" | "transferencia", number>;
  porRevisar: CashPayment[];
}

/** Confirmación previa al cierre: repasa contado, diferencia y pendientes. */
export function CloseConfirmModal({ close, esperado, porRevisar }: Props) {
  return (
    <Modal
      open={close.confirmClose}
      onClose={() => close.setConfirmClose(false)}
      title="Confirmar cierre de caja"
    >
      <div className="space-y-3 p-5 text-sm">
        <p className="text-ink/70">
          Revisa el cuadre antes de cerrar. Después del corte no se puede editar lo contado.
        </p>
        {close.openTables.length > 0 && (
          <div role="alert" className="rounded-xl border-2 border-ink bg-butter px-3 py-2">
            <p className="font-semibold">
              Primero debes resolver {close.openTables.length} mesa(s) abierta(s).
            </p>
            <p className="mt-1 text-[12px] text-ink/70">
              Una mesa huérfana se libera sin cobro: su pedido se anula, sus comandas salen de
              cocina y queda registrada en la auditoría. Las mesas por pagar deben cobrarse antes.
            </p>
            <div className="mt-2 space-y-1.5">
              {close.openTables.map((table) => (
                <div key={table.id} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-semibold">
                    Mesa {table.code} · {table.status === "por_pagar" ? "por pagar" : "abierta"}
                  </span>
                  <button
                    type="button"
                    onClick={() => void close.liberarMesa(table.id)}
                    className="shrink-0 rounded-lg border-2 border-ink bg-coral px-2 py-1 text-[11px] font-semibold text-coral-foreground"
                  >
                    Liberar sin cobro
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void close.liberarMesasAbiertas()}
              className="mt-2 w-full rounded-lg border-2 border-ink bg-ink px-2 py-1.5 text-[11px] font-semibold text-canvas"
            >
              Liberar todas sin cobro
            </button>
          </div>
        )}
        <div className="space-y-1">
          {METHODS.map((m) => (
            <div key={m} className="flex items-center justify-between">
              <span className="capitalize">{m}</span>
              <span className="font-semibold">
                {formatCLP(close.counted[m])}{" "}
                <span className="text-ink/50">
                  ({formatCLP(difference(close.counted[m], esperado[m]))})
                </span>
              </span>
            </div>
          ))}
        </div>
        <p
          className={`rounded-xl border-2 border-ink px-3 py-2 font-semibold ${
            close.diffTotal === 0 ? "bg-lime/40" : "bg-coral/30"
          }`}
        >
          {differenceLabel(close.diffTotal)} {formatCLP(Math.abs(close.diffTotal))}
        </p>
        {porRevisar.length > 0 && (
          <div className="rounded-xl border-2 border-ink bg-butter px-3 py-2">
            <p className="text-[12px] font-semibold">
              {porRevisar.length} cobro(s) electrónico(s) tomados sin conexión: confirma el
              comprobante del POS de tarjeta antes de cerrar.
            </p>
            <ul className="mt-1 space-y-0.5 text-[11px]">
              {porRevisar.map((p) => (
                <li key={p.id}>
                  {timeLabel(p.createdAt)} · mesa {p.tableCode} · {p.method} · {formatCLP(p.amount)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!close.usaArqueo && (
          <p className="text-[12px] text-ink/60">
            No usaste el arqueo por billetes: se guardará el monto tecleado.
          </p>
        )}
        <div className="flex gap-2">
          <button
            onClick={() => close.setConfirmClose(false)}
            className="flex-1 rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold"
          >
            Volver a contar
          </button>
          <BusyButton
            onClick={close.cerrar}
            disabled={close.openTables.length > 0}
            className="flex-1 rounded-xl border-2 border-ink bg-coral px-3 py-2 text-sm font-semibold text-coral-foreground"
          >
            Cerrar caja
          </BusyButton>
        </div>
      </div>
    </Modal>
  );
}
