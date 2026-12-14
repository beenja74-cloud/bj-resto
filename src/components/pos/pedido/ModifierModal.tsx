import { BusyButton } from "@/components/pos/Loaders";
import { Modal } from "@/components/pos/Modal";
import { formatCLP, type ModifierOption } from "@/lib/pos-data";

interface Props {
  open: boolean;
  title: string;
  options: ModifierOption[];
  selected: ModifierOption[];
  onToggle: (mod: ModifierOption) => void;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  confirmLabel: string;
  busyLabel: string;
  notice?: string | null;
  emptyText?: string | null;
}

/** Modal de modificadores: sirve para agregar y para corregir una línea. */
export function ModifierModal({
  open,
  title,
  options,
  selected,
  onToggle,
  onClose,
  onConfirm,
  confirmLabel,
  busyLabel,
  notice,
  emptyText,
}: Props) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <>
        {notice && (
          <p className="mt-2 rounded-lg border-2 border-ink bg-coral px-2 py-1 text-[11px] font-semibold text-coral-foreground">
            {notice}
          </p>
        )}
        {!notice && (
          <p className="text-[11px] uppercase tracking-[0.14em] text-ink/50">Modificadores</p>
        )}
        <div className="mt-3 space-y-2">
          {options.map((mod) => {
            const active = selected.some((p) => p.id === mod.id);
            return (
              <button
                key={mod.id}
                onClick={() => onToggle(mod)}
                className={`flex w-full items-center justify-between rounded-xl border-2 border-ink px-3 py-2 text-sm font-medium ${
                  active ? "bg-butter" : "bg-canvas"
                }`}
              >
                <span>{mod.name}</span>
                <span className="font-display font-semibold">
                  {mod.price ? `+${formatCLP(mod.price)}` : "—"}
                </span>
              </button>
            );
          })}
          {options.length === 0 && emptyText && <p className="text-sm text-ink/50">{emptyText}</p>}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            onClick={onClose}
            className="rounded-xl border-2 border-ink bg-card py-2.5 text-sm font-semibold"
          >
            Cancelar
          </button>
          <BusyButton
            busyLabel={busyLabel}
            onClick={onConfirm}
            className="pop rounded-xl border-2 border-ink bg-lime py-2.5 text-sm font-semibold text-lime-foreground"
          >
            {confirmLabel}
          </BusyButton>
        </div>
      </>
    </Modal>
  );
}
