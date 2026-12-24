import {
  applyLineDelivery,
  applyTicketStatus,
  createCocinaService,
} from "@/lib/services/cocina-service";
import { getTenantContext } from "@/lib/tenant/context";
import { printKitchenBatch } from "@/lib/kitchen-print";
import { toast } from "sonner";
import {
  enqueueOp,
  isNetworkFailure,
  isOffline,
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

import { fail } from "../helpers";
import { emitPosEvent } from "../events";
import { groupByStation } from "../logic";
import type { KitchenSlice, PosSlice } from "../types";

/** Escrituras de cocina: siempre por el motor (scope de servidor forzado). */
const cocina = () => createCocinaService(getTenantContext());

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
      fail((await cocina().enviarComandas(rows)).error);
      fail((await cocina().marcarEnviadas(ids, sentAt)).error);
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
    // Si ya quedaron todos los platos en la mesa, la comanda se cierra sola.
    const { lines, status, deliveredAt, todos, row } = applyLineDelivery(
      ticket,
      lineIndex,
      delivered,
      actor,
      at,
    );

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

    fail((await cocina().guardarEntrega(ticketId, row)).error);

    if (todos) await announceDelivered(scope, { ...ticket, lines });
  },

  setTicketStatus: async (ticketId, status) => {
    const scope = await resolvePosScope();
    const ticket = get().tickets.find((t) => t.id === ticketId);
    const actor = get().actor;
    // La comanda entregada NO desaparece: queda en verde para que el garzón
    // vea de un vistazo qué ya llevó a la mesa y qué sigue pendiente.
    // Entregar la comanda completa marca también cada plato (y al deshacer los libera).
    const { lines, deliveredAt, entregado, row } = applyTicketStatus(
      ticket,
      status,
      actor,
      status === "entregado" ? new Date().toISOString() : null,
    );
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
    // Base sin las columnas de entrega todavía (migración 25 pendiente).
    fail((await cocina().guardarEntrega(ticketId, row)).error);

    // Al entregar se descuentan los insumos: así el stock queda justificado.
    if (entregado && ticket) await announceDelivered(scope, ticket);
  },

  /** Alerta de una comanda completa (cocina o garzón). */
  setTicketPriority: async (ticketId, priority, note) => {
    set((s) => ({
      tickets: s.tickets.map((t) =>
        t.id === ticketId ? { ...t, priority, alertNote: note ?? t.alertNote } : t,
      ),
    }));
    try {
      fail((await cocina().guardarPrioridad(ticketId, priority, note ?? null)).error);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la prioridad");
      throw error;
    }
  },
});
