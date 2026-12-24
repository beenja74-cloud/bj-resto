import { supabase } from "@/integrations/supabase/client";
import { printKitchenBatch } from "@/lib/kitchen-print";
import { toast } from "sonner";
import {
  enqueueOp,
  isNetworkFailure,
  isOffline,
  matchLineIds,
  newLocalId,
  reportNetwork,
} from "@/lib/offline-queue";
import {
  topPriority,
  type KitchenStatus,
  type KitchenTicket,
  type Priority,
  type Station,
} from "@/lib/pos-data";
import { resolvePosScope, type PosScope } from "@/lib/tenant/pos-scope";

import { fail, softUpdate } from "../helpers";
import { emitPosEvent } from "../events";
import { groupByStation } from "../logic";
import type { KitchenSlice, PosSlice } from "../types";

function missingKitchenColumns(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST204" ||
    error.code === "42703" ||
    /column .* does not exist|Could not find the .* column/i.test(error.message ?? "")
  );
}

/**
 * Avisa que una comanda quedó entregada. Inventario (consumidor en
 * `src/store/pos/consumers/inventory.ts`) descuenta los insumos; cocina ya
 * no conoce recetas ni stock. Se espera al bus para conservar el orden de
 * efectos que tenía el descuento directo.
 */
async function announceDelivered(scope: PosScope, ticket: KitchenTicket): Promise<void> {
  await emitPosEvent(
    {
      type: "cocina.comanda_entregada",
      payload: {
        ticketId: ticket.id,
        tableCode: ticket.tableCode,
        lines: ticket.lines.map((l) => ({
          name: l.name,
          qty: Number(l.qty) || 0,
          itemId: l.itemId ?? null,
        })),
      },
    },
    { scope },
  );
}

/** Cocina: envío de comandas, estados y alertas. */
export const createKitchenSlice: PosSlice<KitchenSlice> = (set, get) => ({
  tickets: [],

  sendToKitchen: async (tableId) => {
    const scope = await resolvePosScope();
    const state = get();
    const order = state.orders.find((o) => o.tableId === tableId);
    const table = state.tables.find((t) => t.id === tableId);
    if (!order || !table) return 0;
    const pending = order.lines.filter((l) => !l.sent);
    if (pending.length === 0) return 0;

    const byStation = groupByStation(pending, state.menu);
    const sentAt = new Date().toISOString();

    // Una llave única por estación: si la red se corta a mitad del envío, el
    // reintento reconoce la misma comanda y no sale duplicada en cocina.
    const rows = Object.entries(byStation).map(([station, lines]) => ({
      tenant_id: scope.tenantId,
      sucursal_id: scope.sucursalId,
      order_id: order.id,
      table_code: table.code,
      station,
      status: "pendiente",
      priority: topPriority(lines.map((l) => l.priority)),
      batch_id: newLocalId(),
      lines: lines.map((l) => ({
        name: l.name,
        qty: l.qty,
        note: l.modifiers.map((m) => m.name).join(", ") || null,
        priority: l.priority ?? "normal",
        seat: l.seat ?? null,
        imageUrl: state.menu.find((m) => m.id === l.itemId)?.imageUrl ?? null,
        // Producto y tiempos: permiten descontar insumos al entregar y mostrar
        // el detalle de cuándo se pidió cada cosa (papas antes, bebida después).
        itemId: l.itemId || null,
        addedAt: l.createdAt ?? null,
        sentAt,
      })),
    }));

    const ids = pending.map((l) => l.id);

    // El papel sale ahora, por LAN / Bluetooth / USB, sin pasar por la nube:
    // la cocina se entera igual aunque no haya internet.
    for (const r of rows) {
      void printKitchenBatch({
        station: r.station,
        tableCode: table.code,
        waiterName: order.waiterName ?? null,
        batchId: r.batch_id,
        at: sentAt,
        lines: r.lines.map((l) => ({
          name: l.name,
          qty: l.qty,
          note: l.note,
          priority: l.priority,
          seat: l.seat,
        })),
      });
    }

    /** Deja la comanda en la cola local (persistida antes de reflejarse) y la pinta como enviada. */
    const queueLocally = async () => {
      await enqueueOp({
        kind: "kitchen",
        payload: { rows, lineIds: ids, sentAt, tableCode: table.code },
      });
      set((s) => ({
        orders: s.orders.map((o) =>
          o.id === order.id
            ? {
                ...o,
                lines: o.lines.map((l) => (ids.includes(l.id) ? { ...l, sent: true, sentAt } : l)),
              }
            : o,
        ),
        tickets: [
          ...s.tickets,
          ...rows.map((r, i) => ({
            id: `offline-${sentAt}-${i}`,
            tableCode: table.code,
            station: r.station as Station,
            status: "pendiente" as KitchenStatus,
            minutes: 0,
            createdAt: sentAt,
            orderId: order.id,
            waiterName: order.waiterName ?? null,
            priority: r.priority as Priority,
            alertNote: null,
            lines: r.lines as KitchenTicket["lines"],
          })),
        ],
      }));
    };

    // Sin internet: no se intenta la red, la comanda queda en cola.
    const announceSent = (queuedOffline: boolean) =>
      emitPosEvent(
        {
          type: "pedidos.enviado_a_cocina",
          payload: { tableId, orderId: order.id ?? null, lineIds: ids, queuedOffline },
        },
        { scope },
      );

    if (isOffline()) {
      await queueLocally();
      await announceSent(true);
      return pending.length;
    }

    try {
      const ins = await supabase
        .from("kitchen_tickets")
        .upsert(rows, { onConflict: "batch_id", ignoreDuplicates: true });
      if (ins.error) {
        // Sólo una base antigua puede usar el contrato previo. Un 42501 no es
        // compatibilidad: debe mostrarse como permiso/migración pendiente.
        if (!missingKitchenColumns(ins.error)) fail(ins.error);
        fail(
          (
            await supabase
              .from("kitchen_tickets")
              .insert(rows.map(({ priority: _p, batch_id: _b, ...rest }) => rest))
          ).error,
        );
      }

      const withTime = await matchLineIds(
        "order_lines",
        supabase.from("order_lines").update({ sent: true, sent_at: sentAt }),
        ids,
      )
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
      if (withTime.error) {
        // Base sin la columna sent_at todavía (migración pendiente).
        fail(
          (
            await matchLineIds(
              "order_lines",
              supabase.from("order_lines").update({ sent: true }),
              ids,
            )
              .eq("tenant_id", scope.tenantId)
              .eq("sucursal_id", scope.sucursalId)
          ).error,
        );
      }
    } catch (e) {
      // Se cayó la red a mitad del envío: la comanda se guarda y se reenvía sola.
      if (!isNetworkFailure(e)) throw e;
      reportNetwork(false);
      await queueLocally();
      await announceSent(true);
      return pending.length;
    }
    await get().load();
    await announceSent(false);
    return pending.length;
  },

  setTicketLineDelivered: async (ticketId, lineIndex, delivered) => {
    const scope = await resolvePosScope();
    const ticket = get().tickets.find((t) => t.id === ticketId);
    if (!ticket) return;
    const actor = get().actor;
    const at = delivered ? new Date().toISOString() : null;
    const lines = ticket.lines.map((l, i) =>
      i === lineIndex
        ? {
            ...l,
            deliveredAt: at,
            deliveredByName: delivered ? (actor?.name ?? null) : null,
          }
        : l,
    );
    // Si ya quedaron todos los platos en la mesa, la comanda se cierra sola.
    const todos = lines.length > 0 && lines.every((l) => l.deliveredAt);
    const status: KitchenStatus = todos
      ? "entregado"
      : ticket.status === "entregado"
        ? "listo"
        : ticket.status;
    const deliveredAt = todos ? at : null;

    set((s) => ({
      tickets: s.tickets.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              lines,
              status,
              deliveredAt,
              deliveredByName: todos ? (actor?.name ?? null) : null,
            }
          : t,
      ),
    }));

    await softUpdate(
      "kitchen_tickets",
      {
        lines,
        status,
        delivered_at: deliveredAt,
        delivered_by_name: todos ? (actor?.name ?? null) : null,
        delivered_by: todos && actor?.kind === "staff" ? actor.id : null,
      },
      ["delivered_at", "delivered_by_name", "delivered_by"],
      { column: "id", value: ticketId },
      scope,
    );

    if (todos) await announceDelivered(scope, { ...ticket, lines });
  },

  setTicketStatus: async (ticketId, status) => {
    const scope = await resolvePosScope();
    const ticket = get().tickets.find((t) => t.id === ticketId);
    const actor = get().actor;
    const entregado = status === "entregado";
    const deliveredAt = entregado ? new Date().toISOString() : null;
    // La comanda entregada NO desaparece: queda en verde para que el garzón
    // vea de un vistazo qué ya llevó a la mesa y qué sigue pendiente.
    // Entregar la comanda completa marca también cada plato (y al deshacer los libera).
    const lines = (ticket?.lines ?? []).map((l) => ({
      ...l,
      deliveredAt,
      deliveredByName: entregado ? (actor?.name ?? null) : null,
    }));
    set((s) => ({
      tickets: s.tickets.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              lines,
              status,
              deliveredAt,
              deliveredByName: entregado ? (actor?.name ?? t.deliveredByName ?? null) : null,
            }
          : t,
      ),
    }));
    const row: Record<string, unknown> = {
      lines,
      status,
      delivered_at: deliveredAt,
      delivered_by_name: entregado ? (actor?.name ?? null) : null,
      delivered_by: entregado && actor?.kind === "staff" ? actor.id : null,
    };
    // Base sin las columnas de entrega todavía (migración 25 pendiente).
    await softUpdate(
      "kitchen_tickets",
      row,
      ["delivered_at", "delivered_by_name", "delivered_by"],
      { column: "id", value: ticketId },
      scope,
    );

    // Al entregar se descuentan los insumos: así el stock queda justificado.
    if (entregado && ticket) await announceDelivered(scope, ticket);
  },

  /** Alerta de una comanda completa (cocina o garzón). */
  setTicketPriority: async (ticketId, priority, note) => {
    const scope = await resolvePosScope();
    set((s) => ({
      tickets: s.tickets.map((t) =>
        t.id === ticketId ? { ...t, priority, alertNote: note ?? t.alertNote } : t,
      ),
    }));
    try {
      await softUpdate(
        "kitchen_tickets",
        { priority, alert_note: note ?? null },
        ["priority", "alert_note"],
        { column: "id", value: ticketId },
        scope,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la prioridad");
      throw error;
    }
  },
});
