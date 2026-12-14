import { BusyButton } from "@/components/pos/Loaders";
import { Modal } from "@/components/pos/Modal";
import type { MenuItem, ModifierOption, OrderLine } from "@/lib/pos-data";

interface Props {
  dupe: { item: MenuItem; modifiers: ModifierOption[]; line: OrderLine } | null;
  onClose: () => void;
  onSumExisting: () => Promise<void> | void;
  onAddSeparate: () => Promise<void> | void;
}

/** Aviso de producto repetido con los mismos modificadores. */
export function DuplicateAlert({ dupe, onClose, onSumExisting, onAddSeparate }: Props) {
  return (
    <Modal open={Boolean(dupe)} onClose={onClose} title="Posible duplicado">
      {dupe && (
        <>
          <p className="font-display text-lg font-semibold">{dupe.item.name}</p>
          <p className="mt-1 text-sm text-ink/70">
            Ya hay {dupe.line.qty} en la comanda con los mismos modificadores
            {dupe.line.sent ? " (ya enviada a cocina)" : ""}. ¿Qué hacemos?
          </p>
          <div className="mt-4 grid gap-2">
            <BusyButton
              busyLabel="Sumando…"
              onClick={onSumExisting}
              className="pop rounded-xl border-2 border-ink bg-lime py-2.5 text-sm font-semibold text-lime-foreground"
            >
              Sumar 1 a la línea existente
            </BusyButton>
            <BusyButton
              busyLabel="Agregando…"
              onClick={onAddSeparate}
              className="rounded-xl border-2 border-ink bg-canvas py-2.5 text-sm font-semibold"
            >
              Agregar como línea aparte
            </BusyButton>
            <button
              onClick={onClose}
              className="rounded-xl border-2 border-ink bg-card py-2.5 text-sm font-semibold"
            >
              Cancelar
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
