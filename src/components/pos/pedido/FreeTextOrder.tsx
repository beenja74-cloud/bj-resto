import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface Props {
  cashOpen: boolean;
  note: string;
  onSave: (note: string) => Promise<void>;
}

/** Nota libre del pedido: instrucciones del cliente que no son un producto. */
export function FreeTextOrder({ cashOpen, note, onSave }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(note);
  const [busy, setBusy] = useState(false);

  function startEditing() {
    setText(note);
    setOpen(true);
  }

  async function submit() {
    if (!cashOpen) {
      toast.error("Caja cerrada: abre la caja para editar la nota del pedido.");
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      await onSave(text.trim());
      toast.success(text.trim() ? "Nota del pedido guardada" : "Nota del pedido eliminada");
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar la nota");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className="mb-3 space-y-2">
        <Button variant="outline" className="w-full sm:w-auto" onClick={startEditing}>
          ✍️ {note ? "Editar nota del pedido" : "Escribir nota del pedido"}
        </Button>
        {note && (
          <div className="rounded-xl border-2 border-ink bg-butter/60 px-3 py-2 text-sm">
            <p className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink/55">
              Nota del pedido
            </p>
            <p className="whitespace-pre-wrap">{note}</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mb-4 space-y-2 rounded-xl border-2 border-ink bg-card p-3">
      <label htmlFor="pedido-nota" className="text-sm font-semibold">
        Nota para este pedido
      </label>
      <p className="text-xs text-ink/60">
        Escribe lo que el cliente pide y no corresponde a un producto: “sangría muy dulce”, “dejar
        espacio para anotar otra indicación”, etc.
      </p>
      <textarea
        id="pedido-nota"
        autoFocus
        rows={3}
        maxLength={500}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder="Ej: Sangría muy dulce. Preguntar si quiere agregar algo más."
        className="w-full rounded-lg border-2 border-ink bg-background p-2 text-sm"
      />
      <p className="text-right text-[10px] text-ink/45">{text.length}/500</p>
      <div className="flex gap-2">
        <Button onClick={() => void submit()} disabled={busy || !cashOpen}>
          {busy ? "Guardando…" : "Guardar nota"}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
