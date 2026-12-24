import { supabase } from "@/integrations/supabase/client";
import { logMoney } from "@/lib/logs";
import {
  enqueueOp,
  isNetworkFailure,
  isOffline,
  newLocalId,
  reportNetwork,
  runOrQueue,
  runOrQueueWithResult,
} from "@/lib/offline-queue";
import { failPos, getPosToken } from "@/lib/pos-session";
import type { Order, Priority } from "@/lib/pos-data";
import { buildServerOrderLineRpc } from "@/lib/server-order-line";

import { emitPosEvent } from "../events";
import type { OrdersSlice, PosGet, PosSet, PosSlice } from "../types";

/**
 * Abre el pedido de la mesa si aún no existe (y lo pinta al instante).
 *
 * Con internet la apertura la decide la base (`pos_open_order`): si otro
 * equipo ya abrió esa mesa, nos sumamos a SU pedido en vez de crear uno
 * paralelo. Sin internet se sigue creando en el equipo y viaja en la cola;
 * el índice único de la base impide el duplicado al reenviar.
 */
async function ensureOrder(set: PosSet, get: PosGet, tableId: string): Promise<Order> {
  const existing = get().orders.find((o) => o.tableId === tableId);
  if (existing) return existing;

  const actor = get().actor;
  const orderId = newLocalId();
  const ticket = `#${Math.floor(Date.now() / 1000) % 100000}`;
  const row: Record<string, unknown> = { id: orderId, table_id: tableId, ticket };
  if (actor) {
    row["waiter_name"] = actor.name;
    if (actor.kind === "staff") row["waiter_id"] = actor.id;
  }
  const order: Order = {
    id: orderId,
    tableId,
    ticket,
    note: null,
    lines: [],
    waiterId: actor?.kind === "staff" ? actor.id : null,
    waiterName: actor?.name ?? null,
  };

  if (!isOffline()) {
    const res = await supabase.rpc("pos_open_order", {
      p_token: getPosToken(),
      p_table_id: tableId,
      p_order_id: orderId,
      p_ticket: ticket,
    });
    if (res.error && isNetworkFailure(res.error)) {
      reportNetwork(false);
    } else {
      failPos(res.error);
      const remote = (Array.isArray(res.data) ? res.data[0] : res.data) as {
        id?: string;
        ticket?: string;
        waiter_id?: string | null;
        waiter_name?: string | null;
      } | null;
      if (remote?.id) {
        const opened: Order = {
          ...order,
          id: remote.id,
          ticket: remote.ticket ?? order.ticket,
          waiterId: remote.waiter_id ?? null,
          waiterName: remote.waiter_name ?? order.waiterName,
        };
        set({ orders: [...get().orders, opened] });
        return opened;
      }
    }
  }

  set({ orders: [...get().orders, order] });
  await runOrQueue({
    kind: "insert",
    payload: {
      table: "orders",
      rows: [row],
      optional: ["waiter_name", "waiter_id"],
      label: "Pedido abierto",
    },
  });
  return order;
}

/** Pedido de la mesa: líneas que todavía no salen a cocina. */
export const createOrdersSlice: PosSlice<OrdersSlice> = (set, get) => ({
  orders: [],

  addLine: async (tableId, item, modifiers, seat = null) => {
    if (item.available === false) throw new Error(`${item.name} está agotado`);
    const station = item.station === "barra" ? "barra" : "cocina";
    const notice = get().operationalNotices.find(
      (candidate) =>
        candidate.active &&
        candidate.station === station &&
        candidate.blockOrders &&
        (!candidate.closesAt || Date.now() >= new Date(candidate.closesAt).getTime()),
    );
    if (notice) throw new Error(`No se puede tomar este pedido: ${notice.message}`);
    // Los identificadores se generan aquí: así la línea existe en pantalla al
    // instante y, cuando vuelve internet, se guarda con el mismo id (sin
    // duplicados ni pedidos fantasma).
    const order = await ensureOrder(set, get, tableId);

    const lineId = newLocalId();
    const createdAt = new Date().toISOString();
    const line = {
      id: lineId,
      clientKey: lineId,
      itemId: item.id,
      name: item.name,
      qty: 1,
      unitPrice: item.price,
      modifiers,
      sent: false,
      createdAt,
      sentAt: null,
      priority: "normal" as Priority,
      seat,
      imageUrl: item.imageUrl,
    };
    const wasFree = get().tables.find((t) => t.id === tableId)?.status === "libre";
    const openedAt = createdAt;
    const created = await runOrQueueWithResult({
      kind: "rpc",
      payload: buildServerOrderLineRpc({
        orderId: order.id,
        itemId: item.id,
        qty: 1,
        modifiers,
        seat,
        clientKey: lineId,
      }),
    });
    // La base asigna su propio id a la línea (el local viaja como client_key).
    // Se adopta ese id de inmediato: así el envío a cocina, la cantidad o la
    // anulación tocan la misma fila que después se cobra en Caja.
    const serverId =
      created.status === "sent" ? (created.data as { id?: unknown } | null)?.id : null;
    if (typeof serverId === "string" && serverId) line.id = serverId;

    // No se expone la línea como pendiente de cocina hasta que el servidor la
    // acepte o la cola offline la guarde. Si la RPC es rechazada, no queda una
    // línea optimista que pueda enviarse a cocina y desaparecer de Caja.
    set((s) => ({
      orders: s.orders.map((o) => (o.id === order.id ? { ...o, lines: [...o.lines, line] } : o)),
      tables: s.tables.map((t) =>
        t.id === tableId && t.status === "libre"
          ? { ...t, status: "ocupada", guests: t.guests || 2, openedAt, openedMinutes: 0 }
          : t,
      ),
    }));

    // Si la mesa estaba libre, se ocupa y arranca su temporizador.
    if (wasFree) {
      const table = get().tables.find((t) => t.id === tableId);
      await runOrQueue({
        kind: "update",
        payload: {
          table: "restaurant_tables",
          patch: { status: "ocupada", guests: table?.guests || 2, opened_at: openedAt },
          ids: [tableId],
          label: "Mesa abierta",
          tableCode: table?.code,
        },
      });
    }
  },

  updateNote: async (tableId, note) => {
    const order = await ensureOrder(set, get, tableId);
    const normalized = note.trim().slice(0, 500);
    set((s) => ({
      orders: s.orders.map((candidate) =>
        candidate.id === order.id ? { ...candidate, note: normalized || null } : candidate,
      ),
    }));
    await runOrQueue({
      kind: "update",
      payload: {
        table: "orders",
        patch: { notes: normalized || null },
        ids: [order.id],
        optional: ["notes"],
        label: "Nota del pedido",
      },
    });
  },

  changeQty: async (tableId, lineId, delta) => {
    const order = get().orders.find((o) => o.tableId === tableId);
    const line = order?.lines.find((l) => l.id === lineId);
    if (!order || !line) return;
    // Una línea ya enviada a cocina (posiblemente servida y consumida) no
    // puede cambiar de cantidad: sólo se anula con motivo registrado.
    if (line.sent)
      throw new Error("La ronda ya fue enviada a cocina: la cantidad no se puede cambiar");
    const qty = line.qty + delta;
    if (qty <= 0) {
      await get().removeLine(tableId, lineId, "Cantidad ajustada a 0");
      return;
    }
    set((s) => ({
      orders: s.orders.map((o) =>
        o.id === order.id
          ? { ...o, lines: o.lines.map((l) => (l.id === lineId ? { ...l, qty } : l)) }
          : o,
      ),
    }));
    await runOrQueue({
      kind: "update",
      payload: { table: "order_lines", patch: { qty }, ids: [lineId], label: "Cantidad" },
    });
  },

  removeLine: async (tableId, lineId, reason) => {
    const motivo = (reason ?? "").trim();
    if (!motivo) throw new Error("Eliminar una línea requiere un motivo");
    const orderLine = get()
      .orders.find((order) => order.tableId === tableId)
      ?.lines.find((line) => line.id === lineId);
    const clientKey = orderLine?.clientKey || lineId;
    let queuedOffline = false;
    const queued = async () =>
      await enqueueOp({
        kind: "rpc",
        payload: {
          fn: "pos_remove_order_line",
          args: { p_line_id: lineId, p_reason: motivo },
          withToken: true,
          label: "Línea eliminada",
        },
      });

    if (isOffline()) {
      // Sin internet la línea se quita en pantalla y el motivo viaja después.
      queuedOffline = true;
      await queued();
    } else {
      const res = await supabase.rpc("pos_remove_order_line", {
        p_token: getPosToken(),
        p_line_id: lineId,
        p_reason: motivo,
      });
      if (res.error && isNetworkFailure(res.error)) {
        queuedOffline = true;
        reportNetwork(false);
        await queued();
      } else {
        failPos(res.error);
      }
    }
    logMoney("linea_eliminada", { mesa: tableId, linea: lineId, motivo });
    set((s) => ({
      orders: s.orders.map((o) =>
        o.tableId === tableId ? { ...o, lines: o.lines.filter((l) => l.id !== lineId) } : o,
      ),
    }));
    await emitPosEvent({
      type: "pedidos.linea_anulada",
      payload: { tableId, lineId, clientKey, queuedOffline, reason: motivo },
    });
  },

  updateLine: async (tableId, lineId, patch) => {
    const order = get().orders.find((o) => o.tableId === tableId);
    const line = order?.lines.find((l) => l.id === lineId);
    if (!order || !line) return;
    // En líneas enviadas sólo se permite reasignar el comensal (para dividir
    // la cuenta); cantidad y modificadores quedan congelados.
    if (line.sent && ((patch.qty !== undefined && patch.qty !== line.qty) || patch.modifiers)) {
      throw new Error("La ronda ya fue enviada a cocina: no se puede corregir la línea");
    }
    const qty = patch.qty ?? line.qty;
    if (qty <= 0) {
      await get().removeLine(tableId, lineId, "Cantidad ajustada a 0");
      return;
    }
    const modifiers = patch.modifiers ?? line.modifiers;
    const seat = patch.seat !== undefined ? patch.seat : (line.seat ?? null);
    const note =
      patch.note !== undefined ? patch.note?.trim().slice(0, 500) || null : (line.note ?? null);
    set((s) => ({
      orders: s.orders.map((o) =>
        o.id === order.id
          ? {
              ...o,
              lines: o.lines.map((l) =>
                l.id === lineId ? { ...l, qty, modifiers, seat, note } : l,
              ),
            }
          : o,
      ),
    }));
    // Tolerante mientras la columna "seat" no esté migrada, y con respaldo
    // local si se cae internet a mitad de la corrección.
    await runOrQueue({
      kind: "update",
      payload: {
        table: "order_lines",
        patch: { qty, modifiers, seat, note },
        ids: [lineId],
        optional: ["seat", "note"],
        label: "Línea corregida",
      },
    });
  },

  /** Alerta de una línea aún no enviada (garzón). */
  setLinePriority: async (tableId, lineId, priority) => {
    set((s) => ({
      orders: s.orders.map((o) =>
        o.tableId === tableId
          ? { ...o, lines: o.lines.map((l) => (l.id === lineId ? { ...l, priority } : l)) }
          : o,
      ),
    }));
    // Pasa por la cola: sin internet la alerta se guarda en el equipo y viaja
    // después, en orden, detrás del alta de la línea.
    await runOrQueue({
      kind: "update",
      payload: {
        table: "order_lines",
        patch: { priority },
        ids: [lineId],
        optional: ["priority"],
        label: "Prioridad",
      },
    });
  },
});
