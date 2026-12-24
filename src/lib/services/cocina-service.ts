/**
 * Motor de cocina (Fase 5): consume contratos de pedidos/productos, no el
 * store compartido. Tablas reales: kitchen_tickets, order_lines,
 * inventory_movements, inventory_items (con scope tenant/sucursal siempre).
 *
 * Todas las escrituras de cocina del POS pasan por aquí (el slice `kitchen`
 * ya no llama a la base directo). Cada método resuelve el scope en servidor,
 * fuerza tenant/sucursal y devuelve `{ error }` sin lanzar, para que el slice
 * siga decidiendo qué es caída de red (cola offline) y qué es rechazo real.
 */
import type { KitchenStatus, KitchenTicket } from "@/lib/pos-data";
import { matchLineIds } from "@/lib/offline-queue";
import type { TenantContext } from "@/lib/tenant/context";

type DbError = { code?: string; message: string } | null;

/** Base antigua sin las columnas nuevas de cocina (priority, batch_id, entrega…). */
export function isMissingKitchenColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST204" ||
    error.code === "42703" ||
    /column .* does not exist|Could not find the .* column/i.test(error.message ?? "")
  );
}

/** Columnas de entrega que una base sin la migración 25 todavía no tiene. */
export const DELIVERY_OPTIONAL_COLUMNS = ["delivered_at", "delivered_by_name", "delivered_by"];

type Actor = { id?: string; name?: string | null; kind?: string } | null | undefined;

/**
 * Marca (o desmarca) un plato de la comanda como entregado. Si quedan todos
 * en la mesa la comanda se cierra sola; si se desmarca uno de una comanda
 * entregada vuelve a "listo". Puro: el slice lo refleja y lo guarda.
 */
export function applyLineDelivery(
  ticket: KitchenTicket,
  lineIndex: number,
  delivered: boolean,
  actor: Actor,
  at: string | null,
) {
  const lines = ticket.lines.map((l, i) =>
    i === lineIndex
      ? {
          ...l,
          deliveredAt: delivered ? at : null,
          deliveredByName: delivered ? (actor?.name ?? null) : null,
        }
      : l,
  );
  const todos = lines.length > 0 && lines.every((l) => l.deliveredAt);
  const status: KitchenStatus = todos
    ? "entregado"
    : ticket.status === "entregado"
      ? "listo"
      : ticket.status;
  const deliveredAt = todos ? at : null;
  const row: Record<string, unknown> = {
    lines,
    status,
    delivered_at: deliveredAt,
    delivered_by_name: todos ? (actor?.name ?? null) : null,
    delivered_by: todos && actor?.kind === "staff" ? (actor.id ?? null) : null,
  };
  return { lines, status, deliveredAt, todos, row };
}

/** Cambia el estado de toda la comanda; entregar marca cada plato y deshacer los libera. */
export function applyTicketStatus(
  ticket: KitchenTicket | undefined,
  status: KitchenStatus,
  actor: Actor,
  at: string | null,
) {
  const entregado = status === "entregado";
  const deliveredAt = entregado ? at : null;
  const lines = (ticket?.lines ?? []).map((l) => ({
    ...l,
    deliveredAt,
    deliveredByName: entregado ? (actor?.name ?? null) : null,
  }));
  const row: Record<string, unknown> = {
    lines,
    status,
    delivered_at: deliveredAt,
    delivered_by_name: entregado ? (actor?.name ?? null) : null,
    delivered_by: entregado && actor?.kind === "staff" ? (actor.id ?? null) : null,
  };
  return { lines, deliveredAt, entregado, row };
}

export function createCocinaService(ctx: TenantContext) {
  /** Update con scope; si la base no tiene alguna columna opcional, reintenta sin ellas. */
  const actualizarTolerante = async (
    id: string,
    row: Record<string, unknown>,
    optional: string[],
  ): Promise<{ error: DbError }> => {
    const scope = await ctx.scope();
    const run = (patch: Record<string, unknown>) =>
      ctx.db
        .from("kitchen_tickets")
        .update(patch)
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    const first = await run(row);
    if (!first.error) return { error: null };
    const fallback: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) if (!optional.includes(k)) fallback[k] = v;
    // Mismo contrato que `softUpdate`: sin columnas obligatorias no hay nada más que guardar.
    if (Object.keys(fallback).length === 0) return { error: null };
    const second = await run(fallback);
    return { error: second.error };
  };

  return {
    /** Comandas visibles para la estación (pendiente/listo). */
    listar: async (station?: string) => {
      const scope = await ctx.scope();
      let q = ctx.db
        .from("kitchen_tickets")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .in("status", ["pendiente", "listo"])
        .order("created_at", { ascending: true });
      if (station) q = q.eq("station", station);
      return q;
    },

    /** Upsert por batch_id: reintentar el envío nunca duplica la comanda. */
    upsertComanda: async (rows: Record<string, unknown>[]) => {
      const scope = await ctx.scope();
      const safe = rows.map((r) => ({
        ...r,
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
      }));
      return ctx.db
        .from("kitchen_tickets")
        .upsert(safe, { onConflict: "batch_id", ignoreDuplicates: true });
    },

    /**
     * Envía las comandas de una mesa (una por estación). Sólo una base antigua
     * sin `priority`/`batch_id` cae al insert previo; un 42501 u otro rechazo
     * se devuelve tal cual (permiso o migración pendiente, no compatibilidad).
     */
    enviarComandas: async (rows: Record<string, unknown>[]): Promise<{ error: DbError }> => {
      const scope = await ctx.scope();
      const safe: Record<string, unknown>[] = rows.map((r) => ({
        ...r,
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
      }));
      const ins = await ctx.db
        .from("kitchen_tickets")
        .upsert(safe, { onConflict: "batch_id", ignoreDuplicates: true });
      if (!ins.error) return { error: null };
      if (!isMissingKitchenColumn(ins.error)) return { error: ins.error };
      const legacy = await ctx.db
        .from("kitchen_tickets")
        .insert(safe.map(({ priority: _p, batch_id: _b, ...rest }) => rest));
      return { error: legacy.error };
    },

    /**
     * Marca líneas como enviadas. Acepta el id real o el `client_key` local
     * (la línea puede no haberse recargado todavía); si la base no tiene
     * `sent_at`, guarda sólo `sent`.
     */
    marcarEnviadas: async (lineIds: string[], sentAt: string): Promise<{ error: DbError }> => {
      const scope = await ctx.scope();
      const run = (patch: Record<string, unknown>) =>
        matchLineIds("order_lines", ctx.db.from("order_lines").update(patch), lineIds)
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId);
      const withTime = await run({ sent: true, sent_at: sentAt });
      if (!withTime.error) return { error: null };
      const plain = await run({ sent: true });
      return { error: plain.error };
    },

    /** Avance de estado con entrega (líneas + delivered_by_* tolerantes). */
    actualizar: async (id: string, patch: Record<string, unknown>) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("kitchen_tickets")
        .update(patch)
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    actualizarTolerante,

    /** Guarda estado/entrega de una comanda (tolera base sin columnas de entrega). */
    guardarEntrega: (id: string, row: Record<string, unknown>) =>
      actualizarTolerante(id, row, DELIVERY_OPTIONAL_COLUMNS),

    /** Alerta de una comanda completa (prioridad + nota). */
    guardarPrioridad: (id: string, priority: string, note: string | null) =>
      actualizarTolerante(id, { priority, alert_note: note }, ["priority", "alert_note"]),
  };
}

export type CocinaService = ReturnType<typeof createCocinaService>;
