import { Modal } from "@/components/pos/Modal";
import { usePaidReceiptActions } from "@/hooks/use-paid-receipt";
import { formatCLP, type Payment } from "@/lib/pos-data";

interface Props {
  payment: Payment | null;
  onClose: () => void;
}

/** Boleta lista para imprimir o enviar justo después de cobrar. */
export function PaidReceiptModal({ payment, onClose }: Props) {
  const { printPaid, sharePaid } = usePaidReceiptActions();

  return (
    <Modal
      open={Boolean(payment)}
      onClose={onClose}
      title={payment ? `Cobro registrado · ${formatCLP(payment.amount)}` : ""}
    >
      {payment && (
        <>
          <p className="text-sm text-ink/60">
            Mesa {payment.tableCode} · {payment.ticket}
            {payment.change ? ` · vuelto ${formatCLP(payment.change)}` : ""}
          </p>
          <div className="mt-4 grid gap-2">
            <button
              onClick={() => printPaid(payment, "boleta")}
              className="pop rounded-xl border-2 border-ink bg-lime py-2.5 text-sm font-semibold text-lime-foreground"
            >
              Imprimir boleta
            </button>
            <button
              onClick={() => void sharePaid(payment, "boleta")}
              className="rounded-xl border-2 border-ink bg-butter/70 py-2.5 text-sm font-semibold"
            >
              Enviar boleta (AirDrop, Bluetooth, correo…)
            </button>
            <button
              onClick={() => printPaid(payment, "detalle")}
              className="rounded-xl border-2 border-ink bg-canvas py-2.5 text-sm font-semibold"
            >
              Imprimir detalle de consumo
            </button>
            <button
              onClick={onClose}
              className="rounded-xl border-2 border-ink bg-card py-2.5 text-sm font-semibold"
            >
              Listo
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
