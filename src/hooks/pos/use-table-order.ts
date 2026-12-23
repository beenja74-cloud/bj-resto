import { useEffect, useState } from "react";

import { canOperateTable, esMando } from "@/lib/access";
import { useAuth } from "@/lib/auth-context";
import { useCashGate } from "@/lib/cash-gate";
import { claimTable, useTableLock } from "@/lib/table-locks";
import { useCocina } from "@/modules/cocina/store";
import { useGarzonaje } from "@/modules/garzonaje/store";
import { usePedidos } from "@/modules/pedidos/store";

/**
 * Estado base de la pantalla de pedido: mesa, orden activa, comensales,
 * permisos y aviso de edición desde otro equipo.
 */
export function useTableOrder(tableId: string) {
  const { session } = useAuth();
  const staff = usePedidos((s) => s.staff);
  const tables = useGarzonaje((s) => s.tables);
  const orders = usePedidos((s) => s.orders);
  const tickets = useCocina((s) => s.tickets);
  const setGuestsStore = useGarzonaje((s) => s.setGuests);
  const { cashOpen } = useCashGate();

  /** Comensal activo: lo que se agregue queda a su nombre. */
  const [seat, setSeat] = useState<number | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);

  /**
   * Mientras esta pantalla está abierta, la mesa queda marcada como "en
   * edición por este equipo". No bloquea a nadie, pero el otro garzón ve el
   * aviso antes de agregar líneas a la misma mesa (con o sin internet).
   */
  const editingElsewhere = useTableLock(tableId);
  useEffect(() => claimTable(tableId, session?.name ?? null), [tableId, session?.name]);

  const table = tables.find((t) => t.id === tableId);
  const order = orders.find((o) => o.tableId === tableId);
  const lines = order?.lines ?? [];

  const guests = table ? table.guests || table.seats || 1 : 1;
  const seatNumbers = Array.from({ length: guests }, (_, i) => i + 1);
  const seatTotals: Record<number, number> = {};
  for (const l of lines) if (l.seat) seatTotals[l.seat] = (seatTotals[l.seat] ?? 0) + l.qty;

  const orderTickets = tickets.filter((t) => t.orderId && t.orderId === order?.id);

  return {
    session,
    staff,
    table,
    order,
    lines,
    orderTickets,
    guests,
    seatNumbers,
    seatTotals,
    seat,
    setSeat,
    setGuests: (n: number) => setGuestsStore(tableId, n),
    /** Un garzón sólo puede intervenir sus propias mesas. */
    allowed: table ? canOperateTable(session, table) : false,
    ownerName: staff.find((s) => s.id === table?.waiterId)?.name ?? null,
    /** Sólo un administrador puede tocar líneas ya enviadas a cocina. */
    isAdmin: esMando(session),
    editingElsewhere,
    cashOpen,
  };
}

export type TableOrder = ReturnType<typeof useTableOrder>;
