import { useMemo, useState } from "react";
import { Pencil } from "lucide-react";
import { BusyButton } from "@/components/pos/Loaders";
import type { OrderDetail } from "@/hooks/pos/use-order-detail";
import {
  agoLabel,
  clockLabel,
  formatCLP,
  groupRounds,
  lineTotal,
  lineWaitMinutes,
  minutesSince,
  PRIORITIES,
  PRIORITY_LABEL,
  priorityStyle,
  type OrderLine,
} from "@/lib/pos-data";

function waitTone(min: number): { label: string; cls: string } {
  if (min >= 20) return { label: `${min} min`, cls: "bg-coral text-coral-foreground" };
  if (min >= 10) return { label: `${min} min`, cls: "bg-butter" };
  return { label: `${min} min`, cls: "bg-lime text-lime-foreground" };
}

interface Props {
  lines: OrderLine[];
  seatNumbers: number[];
  isAdmin: boolean;
  detail: OrderDetail;
  onPriority: (lineId: string, priority: OrderLine["priority"]) => void;
  onEdit: (line: OrderLine) => void;
  onNote: (lineId: string, note: string) => Promise<void>;
}

/** Listado de la comanda por rondas, con tiempos y estado en cocina. */
export function OrderLines({
  lines,
  seatNumbers,
  isAdmin,
  detail,
  onPriority,
  onEdit,
  onNote,
}: Props) {
  const [noteLine, setNoteLine] = useState<OrderLine | null>(null);
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const rounds = useMemo(
    () => groupRounds(lines, (l) => ({ sentAt: l.sentAt, addedAt: l.createdAt })),
    [lines],
  );
  if (lines.length === 0) {
    return <p className="px-1 text-[11px] text-ink/45">Toca un producto para agregarlo.</p>;
  }

  return (
    <>
      {rounds.map((round, r, all) => (
        <div
          key={round.key}
          className="space-y-3 rounded-2xl border-2 border-ink/25 bg-card/50 p-2"
        >
          <div className="flex items-center justify-between gap-2 px-1 text-[10px] font-bold uppercase tracking-[0.12em] text-ink/55">
            <span>
              Ronda {r + 1} · {round.sent ? `enviada ${clockLabel(round.at)}` : "sin enviar"}
            </span>
            <span>{agoLabel(round.at)}</span>
          </div>
          {r > 0 && all[r - 1]?.at && round.at && (
            <p className="px-1 text-[10px] text-ink/45">
              +{minutesSince(all[r - 1]!.at) - minutesSince(round.at)} min después de la ronda {r}
            </p>
          )}
          {round.lines.map((line) => {
            const tone = waitTone(lineWaitMinutes(line));
            const image = detail.lineImage(line);
            const k = detail.lineKitchen(line);
            return (
              <div key={line.id} className="rounded-xl border-2 border-ink bg-canvas p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2">
                    {/* Miniatura del plato/bebida para reconocerlo de un vistazo */}
                    {image ? (
                      <img
                        src={image}
                        alt={line.name}
                        loading="lazy"
                        className="size-10 shrink-0 rounded-lg border-2 border-ink object-cover"
                      />
                    ) : (
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg border-2 border-ink bg-butter/40 text-[9px] font-bold text-ink/40">
                        S/F
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">{line.name}</p>
                      <p className="break-words text-[11px] text-ink/60">
                        {line.modifiers.map((m) => `+${m.name}`).join(", ") || "Sin modificadores"}
                      </p>
                      {line.note && (
                        <p className="mt-1 break-words text-[11px] font-semibold text-ink/75">
                          Nota: {line.note}
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="font-display text-sm font-semibold">{formatCLP(lineTotal(line))}</p>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                    Comensal
                  </label>
                  <select
                    value={line.seat ?? ""}
                    onChange={(e) =>
                      detail.setLineSeat(line.id, e.target.value ? Number(e.target.value) : null)
                    }
                    className="rounded-lg border-2 border-ink bg-card px-2 py-0.5 text-[11px] font-semibold"
                  >
                    <option value="">Mesa</option>
                    {seatNumbers.map((n) => (
                      <option key={n} value={n}>
                        Comensal {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {line.sent ? (
                    /* Ronda ya enviada a cocina: la cantidad queda congelada.
                         Sin esto un garzón podía bajar o borrar productos ya
                         servidos antes de cobrar. */
                    <span className="rounded-lg border-2 border-ink bg-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-canvas">
                      x{line.qty} · enviado
                    </span>
                  ) : (
                    <>
                      <BusyButton
                        busyLabel="…"
                        onClick={() => detail.changeQty(line.id, -1)}
                        className="size-7 rounded-lg border-2 border-ink bg-card text-sm font-bold"
                      >
                        −
                      </BusyButton>
                      <span className="w-6 text-center font-display text-sm font-bold">
                        {line.qty}
                      </span>
                      <BusyButton
                        busyLabel="…"
                        onClick={() => detail.changeQty(line.id, 1)}
                        className="size-7 rounded-lg border-2 border-ink bg-card text-sm font-bold"
                      >
                        +
                      </BusyButton>
                    </>
                  )}
                  <span
                    className={`rounded-lg border-2 border-ink px-2 py-0.5 text-[10px] font-bold ${tone.cls}`}
                    title={line.sent ? "Tiempo en cocina" : "Tiempo desde que se agregó"}
                  >
                    {tone.label}
                  </span>
                  <span className="ml-auto min-w-0 break-words text-right text-[10px] uppercase tracking-[0.14em] text-ink/50">
                    {line.sent
                      ? `En cocina desde ${clockLabel(line.sentAt ?? line.createdAt)}`
                      : `Agregada ${clockLabel(line.createdAt)}`}
                  </span>
                </div>
                {/* Estado en vivo que reporta cocina para esta línea. */}
                {k && (
                  <div className="mt-2 flex items-center gap-2">
                    <span
                      className={`rounded-lg border-2 border-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] ${k.cls}`}
                    >
                      {k.label}
                    </span>
                    {k.station && (
                      <span className="text-[10px] uppercase tracking-[0.12em] text-ink/45">
                        {k.station}
                      </span>
                    )}
                  </div>
                )}

                {/* Alertas que viajan a cocina junto con la comanda. */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {PRIORITIES.map((p) => (
                    <BusyButton
                      key={p.key}
                      busyLabel="…"
                      onClick={() => onPriority(line.id, p.key)}
                      title={PRIORITY_LABEL[p.key]}
                      className={`rounded-lg border-2 border-ink px-2 py-0.5 text-[10px] font-bold ${
                        (line.priority ?? "normal") === p.key ? priorityStyle(p.key) : "bg-card"
                      }`}
                    >
                      {p.short}
                    </BusyButton>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNoteLine(line);
                      setNoteText(line.note ?? "");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-ink bg-butter px-2 py-0.5 text-[11px] font-semibold"
                    aria-label={`Editar nota de ${line.name}`}
                  >
                    <Pencil size={12} aria-hidden="true" />
                    {line.note ? "Editar nota" : "Nota"}
                  </button>
                  {!line.sent && (
                    <button
                      onClick={() => onEdit(line)}
                      className="rounded-lg border-2 border-ink bg-card px-2 py-0.5 text-[11px] font-semibold"
                    >
                      Corregir
                    </button>
                  )}
                  {(!line.sent || isAdmin) && (
                    <BusyButton
                      busyLabel="…"
                      onClick={() => detail.removeLine(line)}
                      className="rounded-lg border-2 border-ink bg-coral px-2 py-0.5 text-[11px] font-semibold text-coral-foreground"
                    >
                      {line.sent ? "Anular (admin)" : "Quitar"}
                    </BusyButton>
                  )}
                  {line.sent && !isAdmin && (
                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/45">
                      Ronda enviada · sólo un administrador puede anular
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}
      {noteLine && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="line-note-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingNote) setNoteLine(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border-2 border-ink bg-card p-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p id="line-note-title" className="font-display text-lg font-semibold">
                  Nota para {noteLine.name}
                </p>
                <p className="text-xs text-ink/60">La verá cocina junto a este producto.</p>
              </div>
              <button
                type="button"
                onClick={() => setNoteLine(null)}
                disabled={savingNote}
                className="rounded-lg border-2 border-ink bg-canvas px-2 py-0.5 text-lg font-bold disabled:opacity-40"
                aria-label="Cerrar nota"
              >
                ×
              </button>
            </div>
            <textarea
              autoFocus
              value={noteText}
              maxLength={500}
              onChange={(event) => setNoteText(event.target.value)}
              placeholder="Ej.: sin cebolla, bien caliente, alergia…"
              className="mt-4 min-h-28 w-full resize-y rounded-xl border-2 border-ink bg-canvas p-3 text-sm outline-none focus:ring-2 focus:ring-ink/30"
              aria-label={`Nota para ${noteLine.name}`}
            />
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-[11px] text-ink/50">{noteText.length}/500</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setNoteText("")}
                  disabled={savingNote || !noteText}
                  className="rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-xs font-semibold disabled:opacity-40"
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={async () => {
                    setSavingNote(true);
                    try {
                      await onNote(noteLine.id, noteText);
                      setNoteLine(null);
                    } finally {
                      setSavingNote(false);
                    }
                  }}
                  className="rounded-lg border-2 border-ink bg-ink px-4 py-2 text-xs font-semibold text-canvas disabled:opacity-40"
                >
                  {savingNote ? "Guardando…" : "Guardar nota"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
