import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

import { AppShell } from "@/components/pos/AppShell";
import { DeliveryBoard } from "@/components/pos/DeliveryBoard";
import { ClienteQrPanel } from "@/components/pos/pedido/ClienteQrPanel";
import { DuplicateAlert } from "@/components/pos/pedido/DuplicateAlert";
import { MenuGrid } from "@/components/pos/pedido/MenuGrid";
import { ModifierModal } from "@/components/pos/pedido/ModifierModal";
import {
  ConsumedDetailModal,
  OrderFooter,
  SendConfirmModal,
} from "@/components/pos/pedido/OrderFooter";
import { OrderLines } from "@/components/pos/pedido/OrderLines";
import { useMenuPicker } from "@/hooks/pos/use-menu-picker";
import { useOrderDetail } from "@/hooks/pos/use-order-detail";
import { useOrderSend } from "@/hooks/pos/use-order-send";
import { useTableOrder } from "@/hooks/pos/use-table-order";
import { tableBlockedMessage } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { usePedidos } from "@/modules/pedidos/store";

export const Route = createFileRoute("/pedido/$tableId")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
      { title: "Toma de pedido · BJresto" },
      {
        name: "description",
        content:
          "Arma la comanda de la mesa: categorías, productos, modificadores y envío a cocina.",
      },
      { property: "og:title", content: "Toma de pedido · BJresto" },
      {
        property: "og:description",
        content: "Comanda por mesa con modificadores, alertas de duplicados y tiempos de atención.",
      },
    ],
  }),
  component: PedidoPage,
});

function PedidoPage() {
  const { tableId } = Route.useParams();
  const navigate = useNavigate();
  const [moreActions, setMoreActions] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [orderFooterHeight, setOrderFooterHeight] = useState(0);
  const orderFooterRef = useRef<HTMLDivElement | null>(null);
  const posLoaded = usePedidos((s) => s.loaded);
  const posLoading = usePedidos((s) => s.loading);
  const posError = usePedidos((s) => s.error);

  useEffect(() => setPortalReady(true), []);

  const base = useTableOrder(tableId);
  const { table, order, lines, orderTickets, guests, seatNumbers, seatTotals, seat, cashOpen } =
    base;

  const detail = useOrderDetail({
    tableId,
    table,
    order,
    lines,
    orderTickets,
    guests,
    staff: base.staff,
  });
  const picker = useMenuPicker({ tableId, lines, seat, cashOpen });
  const send = useOrderSend({ tableId, lines, cashOpen });

  useEffect(() => {
    if (lines.length === 0 || !portalReady) {
      setOrderFooterHeight(0);
      return;
    }

    const node = orderFooterRef.current;
    if (!node) return;

    const measure = () => setOrderFooterHeight(Math.ceil(node.getBoundingClientRect().height));
    measure();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [lines.length, moreActions, portalReady]);

  const orderFooterStyle =
    orderFooterHeight > 0
      ? ({ "--order-footer-height": `${orderFooterHeight}px` } as CSSProperties)
      : undefined;

  if (!table) {
    return (
      <AppShell view="mesas" title="Toma de pedido" backTo="/app/mesas">
        <div className="grid flex-1 place-items-center p-6 text-center">
          <div className="max-w-sm space-y-3">
            <h1 className="font-display text-xl font-semibold">
              {posLoading || (!posLoaded && !posError)
                ? "Cargando la mesa…"
                : posError
                  ? "No pudimos cargar la mesa"
                  : "No encontramos esta mesa"}
            </h1>
            <p className="text-sm text-ink/60" role="status">
              {posLoading || (!posLoaded && !posError)
                ? "Estamos consultando las mesas del local."
                : posError
                  ? "Revisa tu conexión y vuelve al mapa de mesas para continuar."
                  : "El enlace puede estar desactualizado o la mesa pertenece a otro local."}
            </p>
            <Button asChild variant="outline">
              <Link to="/app/mesas">Volver al mapa de mesas</Link>
            </Button>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!base.allowed) {
    return (
      <AppShell view="mesas" title={`Mesa ${table.code}`}>
        <div className="grid flex-1 place-items-center p-6 text-center">
          <div className="max-w-sm space-y-3">
            <p className="font-display text-xl font-semibold">Mesa de otro garzón</p>
            <p className="text-sm text-ink/60">{tableBlockedMessage(base.ownerName)}</p>
            <button
              onClick={() => void navigate({ to: "/app/mesas" })}
              className="pop rounded-xl border-2 border-ink bg-card px-4 py-2 text-sm font-semibold"
            >
              Volver al mapa de mesas
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell view="mesas" title={`Pedido · Mesa ${table.code}`} backTo="/app/mesas">
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section
          className={`min-w-0 flex-1 overflow-auto p-2 sm:p-4 ${
            lines.length > 0
              ? "order-2 pb-[calc(var(--order-footer-height,_9rem)_+_1rem)] sm:pb-[calc(var(--order-footer-height,_9rem)_+_1rem)] lg:order-1 lg:pb-4"
              : "order-1 pb-4"
          }`}
          style={orderFooterStyle}
        >
          <ClienteQrPanel />
          {base.editingElsewhere && (
            <div className="mb-4 rounded-xl border-2 border-ink bg-butter px-4 py-3 text-sm font-semibold">
              Mesa en edición por {base.editingElsewhere.deviceName}
              {base.editingElsewhere.staffName ? ` · ${base.editingElsewhere.staffName}` : ""}. Este
              aviso es sólo informativo: nadie queda bloqueado, así que si ambos guardan, los
              cambios de uno pueden sobrescribir los del otro. Coordinen antes de agregar líneas
              (sin internet cada equipo sube lo suyo por separado).
            </div>
          )}
          {!cashOpen && (
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border-2 border-ink bg-butter px-4 py-3 text-sm font-semibold">
              <span>Caja cerrada: no se pueden tomar pedidos ni cobrar.</span>
              <Link
                to="/caja"
                search={{ mesa: tableId }}
                className="rounded-lg border-2 border-ink bg-card px-3 py-1.5 text-xs font-semibold"
              >
                Abrir caja
              </Link>
            </div>
          )}

          {detail.lateLines.length > 0 && (
            <div className="mb-4 rounded-xl border-2 border-ink bg-coral px-4 py-3 text-sm font-semibold text-coral-foreground">
              {detail.lateLines.length} producto(s) llevan más de 20 min esperando en cocina:{" "}
              {detail.lateLines.map((l) => l.name).join(", ")}
            </div>
          )}

          {/* Entregas de esta mesa: el garzón marca en verde lo que ya llevó. */}
          {orderTickets.length > 0 && (
            <DeliveryBoard
              tickets={orderTickets}
              title={`Entregas · Mesa ${table.code}`}
              empty="Sin comandas en cocina."
            />
          )}

          {table.status === "por_pagar" && (
            <div className="mb-4 space-y-2 rounded-2xl border-2 border-ink bg-butter p-3">
              <div>
                <p className="font-display text-sm font-semibold">
                  Cuenta pendiente · Mesa {table.code}
                </p>
                <p className="text-xs text-ink/60">
                  Abre Caja y pagos directamente en esta mesa. El pago se confirma allá.
                </p>
              </div>
              <Button
                asChild
                className="pop w-full rounded-xl border-2 border-ink bg-coral py-3 text-sm font-semibold text-coral-foreground hover:bg-coral/90"
              >
                <Link to="/caja" search={{ mesa: tableId }}>
                  Cobrar mesa {table.code}
                </Link>
              </Button>
            </div>
          )}

          <MenuGrid
            categories={picker.categories}
            items={picker.items}
            lines={lines}
            onPick={picker.openItem}
          />
        </section>

        <aside
          className={`relative flex w-full shrink-0 flex-col border-t-2 border-ink bg-card lg:w-[380px] lg:border-l-2 lg:border-t-0 ${
            lines.length > 0 ? "order-1 lg:order-2" : "order-2"
          }`}
        >
          <div
            className={`space-y-2 overflow-auto px-3 sm:px-5 ${
              lines.length === 0
                ? "pb-2 pt-2"
                : "flex-1 pb-2 pt-2 lg:pb-[calc(var(--order-footer-height,_10rem)_+_1rem)]"
            }`}
            style={lines.length > 0 ? orderFooterStyle : undefined}
          >
            <OrderLines
              lines={lines}
              seatNumbers={seatNumbers}
              isAdmin={base.isAdmin}
              detail={detail}
              onPriority={send.setLinePriority}
              onEdit={picker.openEdit}
              onNote={detail.setLineNote}
            />
          </div>
        </aside>
      </div>

      {portalReady && lines.length > 0
        ? createPortal(
            <div
              ref={orderFooterRef}
              className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:left-auto lg:right-0 lg:w-[380px] lg:justify-stretch"
            >
              <div className="pointer-events-auto w-full max-w-md">
                <OrderFooter
                  lines={lines}
                  total={detail.total}
                  cashOpen={cashOpen}
                  detail={detail}
                  send={send}
                  moreActions={moreActions}
                  onToggleMore={() => setMoreActions((v) => !v)}
                  tableCode={table.code}
                  guests={guests}
                  seatNumbers={seatNumbers}
                  seat={seat}
                  seatTotals={seatTotals}
                  onSetGuests={base.setGuests}
                  onSetSeat={base.setSeat}
                />
              </div>
            </div>,
            document.body,
          )
        : null}

      <ConsumedDetailModal
        open={detail.showDetalle}
        onClose={() => detail.setShowDetalle(false)}
        tableCode={table.code}
        lines={lines}
        total={detail.total}
      />

      <ModifierModal
        open={Boolean(picker.modalItem)}
        title={picker.modalItem?.name ?? ""}
        options={picker.modalItem?.modifiers ?? []}
        selected={picker.picked}
        onToggle={picker.togglePicked}
        onClose={() => picker.setModalItem(null)}
        onConfirm={() => {
          if (picker.modalItem) picker.tryAdd(picker.modalItem, picker.picked);
          picker.setModalItem(null);
        }}
        confirmLabel="Agregar"
        busyLabel="Agregando…"
      />

      <DuplicateAlert
        dupe={picker.dupe}
        onClose={() => picker.setDupe(null)}
        onSumExisting={picker.addToExisting}
        onAddSeparate={() => {
          if (picker.dupe) picker.commitAdd(picker.dupe.item, picker.dupe.modifiers);
          picker.setDupe(null);
        }}
      />

      <ModifierModal
        open={Boolean(picker.editing)}
        title={picker.editing ? `Corregir · ${picker.editing.name}` : ""}
        options={picker.editItem?.modifiers ?? picker.editing?.modifiers ?? []}
        selected={picker.editMods}
        onToggle={picker.toggleEditMod}
        onClose={() => picker.setEditing(null)}
        onConfirm={picker.saveEdit}
        confirmLabel="Guardar cambios"
        busyLabel="Guardando…"
        notice={picker.editing?.sent ? "Ya enviada a cocina: avisa al equipo del cambio." : null}
        emptyText="Este producto no tiene modificadores."
      />

      <SendConfirmModal send={send} />
    </AppShell>
  );
}
