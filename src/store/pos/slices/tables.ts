import { supabase } from "@/integrations/supabase/client";
import { logMoney } from "@/lib/logs";
import { isOffline, newLocalId, runOrQueue } from "@/lib/offline-queue";

import { fail } from "../helpers";
import { planAutoBalance } from "../logic";
import { str } from "../mappers";
import type { PosSlice, TablesSlice } from "../types";

/**
 * Alta y baja del salón: la base decide.
 *
 * Las mesas y sectores se crean y borran con funciones de la base
 * (`pos_mesa_crear`, `pos_mesa_eliminar`, `pos_sector_crear`,
 * `pos_sector_eliminar`, del archivo `100_mesas-crud-por-rol.sql`). Así el
 * local se resuelve por la persona que opera —no por la cabecera del
 * navegador—, el rol se valida en el servidor y los errores llegan con un
 * mensaje entendible («la mesa tiene un pedido abierto»).
 *
 * Si esa función todavía no está instalada, se vuelve al camino antiguo para
 * no dejar la pantalla inservible.
 */
function noInstalada(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const message = error.message ?? "";
  return code === "PGRST202" || /Could not find the function|does not exist/i.test(message);
}

/** Salón: sectores, mesas, apertura y reparto de garzones. */
export const createTablesSlice: PosSlice<TablesSlice> = (set, get) => ({
  sections: [],
  tables: [],

  createSection: async (name) => {
    const { error } = await supabase.rpc("pos_sector_crear", {
      p_nombre: name,
      p_mesas: 0,
      p_sillas: 4,
    });
    if (noInstalada(error)) {
      fail(
        (await supabase.from("sections").insert({ name, sort: get().sections.length + 1 })).error,
      );
    } else {
      fail(error);
    }
    await get().load();
  },

  createSectionWithTables: async ({ name, tables, seats, prefix }) => {
    const count = Math.max(0, Math.min(60, Math.floor(tables)));
    const { error } = await supabase.rpc("pos_sector_crear", {
      p_nombre: name,
      p_mesas: count,
      p_sillas: Math.max(1, seats),
      p_prefijo: prefix ?? null,
    });

    if (noInstalada(error)) {
      const creado = await supabase
        .from("sections")
        .insert({ name, sort: get().sections.length + 1 })
        .select("id")
        .single();
      fail(creado.error);
      const sectionId = str((creado.data as Record<string, unknown> | null)?.["id"]);
      if (count > 0) {
        const base = (prefix ?? name.trim().charAt(0) ?? "M").toUpperCase();
        const existing = new Set(get().tables.map((t) => t.code.toUpperCase()));
        const rows: { code: string; section_id: string; seats: number }[] = [];
        let n = 1;
        while (rows.length < count) {
          const code = `${base}${n}`;
          if (!existing.has(code.toUpperCase())) {
            rows.push({ code, section_id: sectionId, seats: Math.max(1, seats) });
            existing.add(code.toUpperCase());
          }
          n += 1;
        }
        fail((await supabase.from("restaurant_tables").insert(rows)).error);
      }
    } else {
      fail(error);
    }
    await get().load();
  },

  setGuests: async (tableId, guests) => {
    const value = Math.max(1, Math.floor(guests));
    set((s) => ({ tables: s.tables.map((t) => (t.id === tableId ? { ...t, guests: value } : t)) }));
    await runOrQueue({
      kind: "update",
      payload: {
        table: "restaurant_tables",
        patch: { guests: value },
        ids: [tableId],
        label: "Comensales de la mesa",
      },
    });
  },

  deleteSection: async (id) => {
    const { error } = await supabase.rpc("pos_sector_eliminar", { p_id: id });
    if (noInstalada(error)) {
      fail((await supabase.from("sections").delete().eq("id", id)).error);
    } else {
      fail(error);
    }
    await get().load();
  },

  createTable: async ({ code, sectionId, seats }) => {
    const { error } = await supabase.rpc("pos_mesa_crear", {
      p_codigo: code,
      p_sector: sectionId || null,
      p_sillas: seats,
    });
    if (noInstalada(error)) {
      fail(
        (
          await supabase
            .from("restaurant_tables")
            .insert({ code, section_id: sectionId || null, seats })
        ).error,
      );
    } else {
      fail(error);
    }
    await get().load();
  },

  updateTable: async (id, patch) => {
    const row: Record<string, unknown> = {};
    if (patch.code !== undefined) row["code"] = patch.code;
    if (patch.sectionId !== undefined) row["section_id"] = patch.sectionId || null;
    if (patch.seats !== undefined) row["seats"] = patch.seats;
    if (patch.color !== undefined) row["color"] = patch.color || null;
    fail((await supabase.from("restaurant_tables").update(row).eq("id", id)).error);
    await get().load();
  },

  deleteTable: async (id) => {
    const { error } = await supabase.rpc("pos_mesa_eliminar", { p_id: id });
    if (noInstalada(error)) {
      fail((await supabase.from("restaurant_tables").delete().eq("id", id)).error);
    } else {
      fail(error);
    }
    await get().load();
  },

  openTable: async (tableId, guests) => {
    const openedAt = new Date().toISOString();
    const actor = get().actor;
    // El temporizador de la mesa arranca de inmediato en pantalla; la base se
    // actualiza ahora o cuando vuelva la conexión.
    set((s) => ({
      tables: s.tables.map((t) =>
        t.id === tableId
          ? {
              ...t,
              status: "ocupada",
              guests,
              openedAt,
              openedMinutes: 0,
              waiterId: t.waiterId ?? (actor?.kind === "staff" ? actor.id : t.waiterId),
            }
          : t,
      ),
    }));
    const table = get().tables.find((t) => t.id === tableId);
    const patch: Record<string, unknown> = { status: "ocupada", guests, opened_at: openedAt };
    // El garzón que abre la mesa queda a cargo si nadie la tenía asignada.
    if (actor?.kind === "staff" && table && !table.waiterId) patch["waiter_id"] = actor.id;
    await runOrQueue({
      kind: "update",
      payload: {
        table: "restaurant_tables",
        patch,
        ids: [tableId],
        optional: ["waiter_id"],
        label: "Mesa abierta",
        tableCode: table?.code,
      },
    });

    if (!get().orders.some((o) => o.tableId === tableId)) {
      const ticket = `#${Math.floor(Date.now() / 1000) % 100000}`;
      const orderId = newLocalId();
      const row: Record<string, unknown> = { id: orderId, table_id: tableId, ticket };
      if (actor) {
        row["waiter_name"] = actor.name;
        if (actor.kind === "staff") row["waiter_id"] = actor.id;
      }
      set((s) => ({
        orders: [
          ...s.orders,
          {
            id: orderId,
            tableId,
            ticket,
            lines: [],
            waiterId: actor?.kind === "staff" ? actor.id : null,
            waiterName: actor?.name ?? null,
          },
        ],
      }));
      await runOrQueue({
        kind: "insert",
        payload: {
          table: "orders",
          rows: [row],
          optional: ["waiter_name", "waiter_id"],
          label: "Pedido abierto",
        },
      });
    }
    if (!isOffline()) await get().load();
  },

  markToPay: async (tableId) => {
    set((s) => ({
      tables: s.tables.map((t) => (t.id === tableId ? { ...t, status: "por_pagar" } : t)),
    }));
    await runOrQueue({
      kind: "update",
      payload: {
        table: "restaurant_tables",
        patch: { status: "por_pagar" },
        ids: [tableId],
        label: "Mesa por pagar",
      },
    });
  },

  /**
   * Cierre de emergencia de una mesa que quedó huérfana (por ejemplo, un
   * pedido abierto con la caja ya cerrada). No cobra ni genera boleta: anula
   * el pedido, saca sus comandas del riel y deja la mesa libre. Queda
   * registrado en la bitácora con el motivo.
   */
  freeTable: async (tableId, reason) => {
    if (isOffline()) throw new Error("Necesitas conexión para liberar la mesa");
    const state = get();
    const table = state.tables.find((t) => t.id === tableId);
    const order = state.orders.find((o) => o.tableId === tableId);
    const motivo = reason.trim() || "sin motivo indicado";

    if (order) {
      fail((await supabase.from("orders").update({ status: "anulada" }).eq("id", order.id)).error);
      fail(
        (
          await supabase
            .from("kitchen_tickets")
            .update({ status: "entregado" })
            .eq("order_id", order.id)
            .neq("status", "entregado")
        ).error,
      );
    }
    fail(
      (
        await supabase
          .from("restaurant_tables")
          .update({ status: "libre", guests: 0, opened_at: null })
          .eq("id", tableId)
      ).error,
    );

    set((s) => ({
      tables: s.tables.map((t) =>
        t.id === tableId
          ? { ...t, status: "libre", guests: 0, openedMinutes: 0, openedAt: null }
          : t,
      ),
      orders: s.orders.filter((o) => o.tableId !== tableId),
      tickets: s.tickets.filter((t) => !order || t.orderId !== order.id),
    }));

    logMoney("mesa_liberada_sin_cobro", {
      mesa: table?.code ?? null,
      pedido: order?.ticket ?? null,
      motivo,
      responsable: state.actor?.name ?? null,
    });
    await get().load();
  },

  assignTable: async (tableId, waiterId) => {
    set((s) => ({
      tables: s.tables.map((t) => (t.id === tableId ? { ...t, waiterId } : t)),
    }));
    await runOrQueue({
      kind: "update",
      payload: {
        table: "restaurant_tables",
        patch: { waiter_id: waiterId },
        ids: [tableId],
        label: "Garzón a cargo",
      },
    });
  },

  autoBalance: async () => {
    const { tables, staff } = get();
    const updates = planAutoBalance(tables, staff);
    if (updates.length === 0) return 0;

    set((s) => ({
      tables: s.tables.map((t) => {
        const u = updates.find((x) => x.id === t.id);
        return u ? { ...t, waiterId: u.waiterId } : t;
      }),
    }));
    for (const u of updates) {
      fail(
        (await supabase.from("restaurant_tables").update({ waiter_id: u.waiterId }).eq("id", u.id))
          .error,
      );
    }
    return updates.length;
  },
});
