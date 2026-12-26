import { toast } from "sonner";

import { BusyButton } from "@/components/pos/Loaders";
import { Modal } from "@/components/pos/Modal";
import type { OrderDetail } from "@/hooks/pos/use-order-detail";
import type { OrderSend } from "@/hooks/pos/use-order-send";
import { CASH_CLOSED_MSG } from "@/lib/cash-gate";
import { clockLabel, formatCLP, lineTotal, type OrderLine } from "@/lib/pos-data";
import { printReceipt, shareReceipt } from "@/lib/receipt";

interface Props {
  lines: OrderLine[];
  total: number;
  cashOpen: boolean;
  detail: OrderDetail;
  send: OrderSend;
  moreActions: boolean;
  onToggleMore: () => void;
  tableCode: string;
  guests: number;
  seatNumbers: number[];
  seat: number | null;
  seatTotals: Record<number, number>;
  onSetGuests: (n: number) => void;
  onSetSeat: (n: number | null) => void;
}

/** Barra flotante: cabecera de comanda, productos, total, envío a cocina, cobro, precuenta y detalle. */
export function OrderFooter({
  lines,
  total,
  cashOpen,
  detail,
  send,
  moreActions,
  onToggleMore,
  tableCode,
  guests,
  seatNumbers,
  seat,
  seatTotals,
  onSetGuests,
  onSetSeat,
}: Props) {
  const { pendientes } = send;

  return (
    <div className="pop-lg rounded-2xl border-2 border-ink bg-card/95 p-2 backdrop-blur-md">
      {/* Cabecera de comanda integrada: mesa, comensales y asientos */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="min-w-0">
          <p className="font-display text-sm font-semibold">Comanda mesa {tableCode}</p>
          <p className="text-[11px] text-ink/50">{guests} comensal(es)</p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">
            Comensales
          </span>
          <button
            onClick={() => onSetGuests(Math.max(1, guests - 1))}
            className="size-6 rounded-lg border-2 border-ink bg-card text-xs font-bold"
          >
            −
          </button>
          <span className="w-5 text-center font-display text-sm font-bold">{guests}</span>
          <button
            onClick={() => onSetGuests(guests + 1)}
            className="size-6 rounded-lg border-2 border-ink bg-card text-xs font-bold"
          >
            +
          </button>
        </div>
      </div>

      {/* Asientos: a nombre de qué comensal se agregan los productos */}
      <div className="mt-1.5 flex flex-wrap gap-1 px-1">
        <button
          onClick={() => onSetSeat(null)}
          className={`rounded-lg border-2 border-ink px-2 py-0.5 text-[11px] font-bold ${
            seat === null ? "bg-ink text-canvas" : "bg-card"
          }`}
        >
          Mesa
        </button>
        {seatNumbers.map((n) => (
          <button
            key={n}
            onClick={() => onSetSeat(n)}
            className={`rounded-lg border-2 border-ink px-2 py-0.5 text-[11px] font-bold ${
              seat === n ? "bg-ink text-canvas" : "bg-card"
            }`}
            title={`Pedido del comensal ${n}`}
          >
            C{n}
            {seatTotals[n] ? <span className="ml-1 opacity-70">{seatTotals[n]}</span> : null}
          </button>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between px-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink/50">
        <span>Productos en la mesa</span>
        <span>
          {lines.length} {lines.length === 1 ? "línea" : "líneas"}
        </span>
      </div>
      <ul
        aria-label="Productos en la comanda"
        className="mt-1 max-h-[24dvh] space-y-1.5 overflow-y-auto overscroll-contain rounded-xl border border-ink/15 bg-canvas/60 p-2 text-[11px] sm:max-h-40"
      >
        {lines.map((line) => (
          <li
            key={line.id}
            className="flex items-start justify-between gap-2 border-b border-ink/10 pb-1.5 last:border-0 last:pb-0"
          >
            <span className="min-w-0 break-words">
              <span className="block font-semibold leading-tight">
                {line.qty}× {line.name}
              </span>
              {line.modifiers.length > 0 && (
                <span className="block text-[10px] leading-tight text-ink/55">
                  {line.modifiers.map((modifier) => modifier.name).join(", ")}
                </span>
              )}
              {line.seat ? (
                <span className="block text-[10px] text-ink/45">Comensal {line.seat}</span>
              ) : null}
            </span>
            <span className="shrink-0 font-display font-semibold">
              {formatCLP(lineTotal(line))}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-1.5 flex items-center justify-between gap-2 border-t-2 border-ink/15 px-1 pt-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
          Total {pendientes > 0 ? `· ${pendientes} sin enviar` : ""}
        </span>
        <span className="font-display text-base font-bold">{formatCLP(total)}</span>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <button
          disabled={!cashOpen}
          onClick={() => {
            if (!cashOpen) {
              toast.error(CASH_CLOSED_MSG);
              return;
            }
            send.openConfirm();
          }}
          className="pop rounded-xl border-2 border-ink bg-lime py-2 text-xs font-semibold text-lime-foreground disabled:opacity-40"
        >
          Enviar a cocina{pendientes > 0 ? ` (${pendientes})` : ""}
        </button>
        <BusyButton
          busyLabel="Cobrando…"
          disabled={total === 0 || !cashOpen}
          onClick={() => send.goToCharge()}
          className="pop rounded-xl border-2 border-ink bg-coral py-2 text-xs font-semibold text-coral-foreground disabled:opacity-40"
        >
          Ir a cobrar
        </BusyButton>
      </div>

      {moreActions && (
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button
            disabled={lines.length === 0}
            onClick={() => printReceipt(detail.buildReceipt("precuenta"))}
            className="min-w-0 rounded-xl border-2 border-ink bg-canvas px-2 py-1.5 text-[11px] font-semibold leading-tight disabled:opacity-40"
          >
            Imprimir precuenta
          </button>
          <button
            disabled={lines.length === 0}
            onClick={() =>
              void shareReceipt(detail.buildReceipt("precuenta")).then((r) =>
                toast.success(
                  r === "descargado"
                    ? "Precuenta lista para enviar (archivo descargado)"
                    : r === "compartido"
                      ? "Precuenta enviada"
                      : "Envío cancelado",
                ),
              )
            }
            className="min-w-0 rounded-xl border-2 border-ink bg-canvas px-2 py-1.5 text-[11px] font-semibold leading-tight disabled:opacity-40"
          >
            Enviar precuenta
          </button>
          {/* El detalle de consumo NO se imprime: se revisa en pantalla. */}
          <button
            disabled={lines.length === 0}
            onClick={() => detail.setShowDetalle(true)}
            className="col-span-2 min-w-0 rounded-xl border-2 border-ink bg-butter/60 px-2 py-1.5 text-[11px] font-semibold leading-tight disabled:opacity-40"
          >
            Ver detalle consumido
          </button>
        </div>
      )}

      <button
        onClick={onToggleMore}
        className="mx-auto mt-1.5 block w-fit rounded-full bg-ink/10 px-3 py-0.5 text-[10px] font-semibold text-ink/70 shadow-sm"
      >
        {moreActions ? "Ocultar" : "Precuenta, enviar y detalle"}
      </button>
    </div>
  );
}

/** Detalle de lo consumido, sólo en pantalla (no se imprime). */
export function ConsumedDetailModal({
  open,
  onClose,
  tableCode,
  lines,
  total,
}: {
  open: boolean;
  onClose: () => void;
  tableCode: string;
  lines: OrderLine[];
  total: number;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Detalle consumido · Mesa ${tableCode}`}
      width="520px"
    >
      <div className="space-y-2">
        {lines.length === 0 ? (
          <p className="text-sm text-ink/50">Sin consumo registrado.</p>
        ) : (
          lines.map((l) => (
            <div
              key={l.id}
              className="flex items-start justify-between gap-3 border-b border-ink/15 pb-2 text-sm"
            >
              <span className="min-w-0">
                <span className="font-semibold">
                  {l.qty}× {l.name}
                </span>
                {l.modifiers.length > 0 && (
                  <span className="block text-[11px] text-ink/55">
                    {l.modifiers.map((m) => m.name).join(", ")}
                  </span>
                )}
                <span className="block text-[11px] text-ink/45">
                  {l.seat ? `Comensal ${l.seat} · ` : ""}
                  {clockLabel(l.sentAt ?? l.createdAt)}
                </span>
              </span>
              <span className="shrink-0 font-display font-bold">{formatCLP(lineTotal(l))}</span>
            </div>
          ))
        )}
        <div className="flex items-center justify-between pt-2 text-base font-bold">
          <span>Total</span>
          <span className="font-display">{formatCLP(total)}</span>
        </div>
        <button
          onClick={onClose}
          className="mt-2 w-full rounded-xl border-2 border-ink bg-card py-2.5 text-sm font-semibold"
        >
          Cerrar
        </button>
      </div>
    </Modal>
  );
}

/** Confirmación antes de mandar las líneas nuevas a cocina. */
export function SendConfirmModal({ send }: { send: OrderSend }) {
  return (
    <Modal
      open={send.confirmSend}
      onClose={() => send.setConfirmSend(false)}
      title={`Enviar ${send.pendientes} línea(s) a cocina`}
    >
      <>
        <ul className="mt-3 max-h-56 space-y-1 overflow-auto text-sm">
          {send.pending.map((l) => (
            <li key={l.id} className="flex justify-between gap-3 border-b border-ink/10 py-1">
              <span>
                {l.qty}× {l.name}
              </span>
              <span className="text-ink/50">
                {l.modifiers.map((m) => m.name).join(", ") || "—"}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            onClick={() => send.setConfirmSend(false)}
            className="rounded-xl border-2 border-ink bg-card py-2.5 text-sm font-semibold"
          >
            Revisar
          </button>
          <BusyButton
            busyLabel="Enviando…"
            onClick={() => send.confirm()}
            className="pop rounded-xl border-2 border-ink bg-lime py-2.5 text-sm font-semibold text-lime-foreground disabled:opacity-50"
          >
            Confirmar envío
          </BusyButton>
        </div>
      </>
    </Modal>
  );
}
