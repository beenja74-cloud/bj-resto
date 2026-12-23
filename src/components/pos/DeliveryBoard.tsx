import { Check, CheckCircle2, Clock, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { BusyButton } from "@/components/pos/Loaders";
import { agoLabel, clockLabel, minutesSince, type KitchenTicket } from "@/lib/pos-data";
import { useCocina } from "@/modules/cocina/store";

/**
 * Tablero de entregas del garzón.
 *
 * La cocina casi nunca alcanza a marcar estados: quien confirma que el plato
 * llegó a la mesa es el garzón. Cada comanda se ve ROJA mientras no se entrega
 * y VERDE apenas se marca; desde ese momento se calcula el tiempo de entrega.
 */

export function deliveryMinutes(t: KitchenTicket): number | null {
  if (!t.deliveredAt || !t.createdAt) return null;
  const ms = new Date(t.deliveredAt).getTime() - new Date(t.createdAt).getTime();
  return Math.max(0, Math.round(ms / 60000));
}

function ToneCard({ ticket, children }: { ticket: KitchenTicket; children: React.ReactNode }) {
  const entregado = ticket.status === "entregado";
  const late = !entregado && minutesSince(ticket.createdAt) >= 15;
  const tone = entregado
    ? "border-ink bg-lime/40"
    : late
      ? "border-ink bg-coral/40 table-pulse"
      : "border-ink bg-coral/15";
  return <div className={`pop rounded-2xl border-2 p-3 ${tone}`}>{children}</div>;
}

export function DeliveryTicketCard({ ticket }: { ticket: KitchenTicket }) {
  const setTicketStatus = useCocina((s) => s.setTicketStatus);
  const setTicketLineDelivered = useCocina((s) => s.setTicketLineDelivered);
  const entregado = ticket.status === "entregado";
  const espera = deliveryMinutes(ticket);
  const puestos = ticket.lines.filter((l) => l.deliveredAt).length;
  const parcial = !entregado && puestos > 0;

  return (
    <ToneCard ticket={ticket}>
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-base font-bold">Mesa {ticket.tableCode}</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/55">
            {ticket.station} · enviada {clockLabel(ticket.createdAt)}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full border-2 border-ink px-2.5 py-0.5 text-[11px] font-bold ${
            entregado
              ? "bg-lime text-lime-foreground"
              : parcial
                ? "bg-butter text-ink"
                : "bg-coral text-coral-foreground"
          }`}
        >
          {entregado
            ? "Entregado"
            : parcial
              ? `Faltan ${ticket.lines.length - puestos}`
              : "Sin entregar"}
        </span>
      </div>

      {/* Entrega plato por plato: el postre o la bebida suele llegar antes del fondo. */}
      <ul className="mb-2 space-y-1 rounded-xl border-2 border-ink/20 bg-card/70 p-2 text-sm">
        {ticket.lines.map((l, i) => {
          const puesto = Boolean(l.deliveredAt);
          return (
            <li key={i} className="flex items-center gap-2">
              <BusyButton
                busyLabel="…"
                onClick={async () => {
                  await setTicketLineDelivered(ticket.id, i, !puesto);
                  toast.success(
                    puesto
                      ? `${l.name}: entrega deshecha`
                      : `${l.name} en la mesa ${ticket.tableCode}`,
                  );
                }}
                aria-label={puesto ? `Deshacer entrega de ${l.name}` : `Entregar ${l.name}`}
                className={`flex size-7 shrink-0 items-center justify-center rounded-lg border-2 border-ink ${
                  puesto ? "bg-lime text-lime-foreground" : "bg-card"
                }`}
              >
                {puesto ? (
                  <Check className="size-4" />
                ) : (
                  <span className="text-[11px] font-bold">{l.qty}</span>
                )}
              </BusyButton>
              <span className={`min-w-0 flex-1 ${puesto ? "text-ink/45 line-through" : ""}`}>
                {l.name}
                {l.note ? ` · ${l.note}` : ""}
              </span>
              <span className="shrink-0 text-xs font-semibold">
                {puesto ? clockLabel(l.deliveredAt ?? null) : `x${l.qty}`}
              </span>
            </li>
          );
        })}
      </ul>

      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-ink/60">
        <Clock className="size-3.5 shrink-0" />
        {entregado
          ? `Entregada en ${espera ?? 0} min${ticket.deliveredByName ? ` · ${ticket.deliveredByName}` : ""}`
          : parcial
            ? `${puestos} de ${ticket.lines.length} en la mesa · esperando hace ${agoLabel(ticket.createdAt)}`
            : `Esperando hace ${agoLabel(ticket.createdAt)}`}
      </p>

      {entregado ? (
        <BusyButton
          busyLabel="Deshaciendo…"
          onClick={async () => {
            await setTicketStatus(ticket.id, "listo");
            toast.message(`Mesa ${ticket.tableCode}: entrega deshecha`);
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-ink bg-card py-2 text-xs font-semibold"
        >
          <Undo2 className="size-3.5" /> Deshacer entrega
        </BusyButton>
      ) : (
        <BusyButton
          busyLabel="Marcando…"
          onClick={async () => {
            await setTicketStatus(ticket.id, "entregado");
            toast.success(`Mesa ${ticket.tableCode}: entregada`);
          }}
          className="pop flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-lime py-3 text-sm font-bold text-lime-foreground"
        >
          <CheckCircle2 className="size-4" />{" "}
          {parcial ? "Entregar lo que falta" : "Marcar entregado"}
        </BusyButton>
      )}
    </ToneCard>
  );
}

export function DeliveryBoard({
  tickets,
  title = "Entregas a la mesa",
  empty = "No hay comandas por entregar.",
}: {
  tickets: KitchenTicket[];
  title?: string;
  empty?: string;
}) {
  const pendientes = tickets.filter((t) => t.status !== "entregado");
  const entregadas = tickets.filter((t) => t.status === "entregado");
  const orden = [
    ...pendientes.sort((a, b) => minutesSince(b.createdAt) - minutesSince(a.createdAt)),
    ...entregadas.slice(0, 6),
  ];

  return (
    <section className="pop-lg mb-6 rounded-2xl border-2 border-ink bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-semibold">{title}</h3>
        <div className="flex gap-2 text-[11px] font-bold">
          <span className="rounded-full border-2 border-ink bg-coral/60 px-2.5 py-0.5">
            {pendientes.length} sin entregar
          </span>
          <span className="rounded-full border-2 border-ink bg-lime/60 px-2.5 py-0.5">
            {entregadas.length} entregadas
          </span>
        </div>
      </div>
      {orden.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed border-ink/40 p-6 text-center text-sm text-ink/50">
          {empty}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {orden.map((t) => (
            <DeliveryTicketCard key={t.id} ticket={t} />
          ))}
        </div>
      )}
    </section>
  );
}
