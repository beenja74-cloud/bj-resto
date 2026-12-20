import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  canSubmitFreeTextOrder,
  hasCorrectionInstruction,
  parseFreeTextOrder,
} from "@/lib/free-text-order";
import type { MenuItem, ModifierOption } from "@/lib/pos-data";

interface Props {
  menu: MenuItem[];
  cashOpen: boolean;
  onAdd: (item: MenuItem, modifiers: ModifierOption[]) => Promise<void>;
}

/** Escribir el pedido en texto libre: "2 empanadas, 1 coca sin hielo". */
export function FreeTextOrder({ menu, cashOpen, onAdd }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = useMemo(() => parseFreeTextOrder(text, menu), [text, menu]);
  const canSubmit = canSubmitFreeTextOrder(parsed);

  async function submit() {
    if (!cashOpen) {
      toast.error("Caja cerrada: abre la caja para tomar pedidos.");
      return;
    }
    if (!canSubmit || busy) return;
    setBusy(true);
    try {
      for (const line of parsed) {
        for (let i = 0; i < line.qty; i++) await onAdd(line.item, line.modifiers);
      }
      toast.success(`${parsed.reduce((n, line) => n + line.qty, 0)} producto(s) agregados`);
      setText("");
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo agregar");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button variant="outline" className="mb-3 w-full sm:w-auto" onClick={() => setOpen(true)}>
        ✍️ Escribir pedido
      </Button>
    );
  }

  return (
    <div className="mb-4 space-y-2 rounded-xl border-2 border-ink bg-card p-3">
      <label htmlFor="pedido-texto" className="text-sm font-semibold">
        Escribe el pedido como te lo dicen
      </label>
      <textarea
        id="pedido-texto"
        autoFocus
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder="Ej: 2 empanadas, 1 coca cola sin hielo y un pisco sour"
        className="w-full rounded-lg border-2 border-ink bg-background p-2 text-sm"
      />
      {hasCorrectionInstruction(text) && (
        <p role="status" className="rounded-lg border border-ink/20 bg-butter px-3 py-2 text-xs">
          Detecté una corrección: se toma como válida solo la instrucción posterior. Revisa cada
          línea antes de agregar.
        </p>
      )}
      {parsed.length > 0 && (
        <ul className="space-y-1 text-sm" aria-live="polite">
          {parsed.map((l, i) => (
            <li key={i} className={l.item ? "" : "text-coral"}>
              {l.item
                ? `✓ ${l.qty} × ${l.item.name}${l.modifiers.length ? ` (${l.modifiers.map((m) => m.name).join(", ")})` : ""}`
                : `✗ Revisa “${l.text}”: no se pudo identificar con seguridad`}
            </li>
          ))}
        </ul>
      )}
      {parsed.some((line) => !line.item) && (
        <p role="status" className="text-xs font-semibold text-coral">
          No se agregará ninguna parte hasta que todas las líneas estén identificadas.
        </p>
      )}
      <div className="flex gap-2">
        <Button onClick={() => void submit()} disabled={busy || !cashOpen || !canSubmit}>
          {busy ? "Agregando…" : "Agregar al pedido"}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
