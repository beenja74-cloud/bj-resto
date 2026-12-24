import { useState } from "react";
import { toast } from "sonner";

import { useBranding } from "@/lib/branding";
import {
  clockLabel,
  lineInKitchen,
  lineKitchenStatus,
  lineTotal,
  lineWaitMinutes,
  orderTotal,
  type KitchenTicket,
  type Order,
  type OrderLine,
  type RestaurantTable,
  type StaffMember,
} from "@/lib/pos-data";
import { receiptDateLabel } from "@/lib/receipt";
import { useCarta } from "@/modules/carta/store";
import { usePedidos } from "@/modules/pedidos/store";

/** Etiqueta y color del estado en cocina de una línea ya enviada. */
const KITCHEN_TONE: Record<string, { label: string; cls: string }> = {
  pendiente: { label: "En cola", cls: "bg-card" },
  preparando: { label: "Preparando", cls: "bg-butter" },
  listo: { label: "Listo para llevar", cls: "bg-lime text-lime-foreground" },
  entregado: { label: "Entregado", cls: "bg-ink text-canvas" },
};

interface Args {
  tableId: string;
  table: RestaurantTable | undefined;
  order: Order | undefined;
  lines: OrderLine[];
  orderTickets: KitchenTicket[];
  guests: number;
  staff: StaffMember[];
}

/** Detalle consumido, tiempos, estado en cocina y acciones sobre las líneas. */
export function useOrderDetail({
  tableId,
  table,
  order,
  lines,
  orderTickets,
  guests,
  staff,
}: Args) {
  const menu = useCarta((s) => s.menu);
  const changeQtyStore = usePedidos((s) => s.changeQty);
  const removeLineStore = usePedidos((s) => s.removeLine);
  const updateLineStore = usePedidos((s) => s.updateLine);
  const branding = useBranding();
  const [showDetalle, setShowDetalle] = useState(false);

  const total = orderTotal(order);
  // Sólo alerta por lo que sigue realmente en cocina: lo entregado o listo
  // para llevar ya no debe avisarle nada al garzón.
  const lateLines = lines.filter((l) => lineInKitchen(l, orderTickets) && lineWaitMinutes(l) >= 20);

  /** Foto del producto: la de la línea o, si falta, la del menú actual. */
  function lineImage(line: OrderLine): string | null {
    return line.imageUrl ?? menu.find((m) => m.id === line.itemId)?.imageUrl ?? null;
  }

  /** Estado real de la línea: en cola, preparando, listo o ya entregado. */
  function lineKitchen(line: OrderLine): { label: string; cls: string; station?: string } | null {
    const status = lineKitchenStatus(line, orderTickets);
    if (!status) return null;
    const tone = KITCHEN_TONE[status] ?? KITCHEN_TONE["pendiente"]!;
    const station = orderTickets.find((t) =>
      t.lines.some((tl) => tl.name === line.name && (tl.seat ?? null) === (line.seat ?? null)),
    )?.station;
    return station ? { ...tone, station } : { ...tone };
  }

  /** Datos comunes de la precuenta y del detalle de consumo. */
  function buildReceipt(kind: "precuenta" | "detalle") {
    return {
      kind,
      business: branding.business,
      subheader: branding.subheader || null,
      logoUrl: branding.logoUrl || null,
      ticket: order?.ticket ?? "#—",
      tableCode: table?.code ?? "—",
      guests,
      waiterName: order?.waiterName ?? staff.find((s) => s.id === table?.waiterId)?.name ?? null,
      dateLabel: receiptDateLabel(),
      items: lines.map((l) => ({
        qty: l.qty,
        name: l.name,
        note: l.modifiers.map((m) => m.name).join(", ") || null,
        seat: l.seat ?? null,
        unitPrice: l.unitPrice,
        total: lineTotal(l),
        at: clockLabel(l.sentAt ?? l.createdAt),
      })),
      totals: { subtotal: total, descuento: 0, propina: 0, total },
      footer:
        kind === "precuenta"
          ? "Precuenta · pide tu boleta en caja"
          : "Detalle de lo consumido en la mesa",
    } as const;
  }

  return {
    total,
    lateLines,
    showDetalle,
    setShowDetalle,
    lineImage,
    lineKitchen,
    buildReceipt,
    changeQty: (lineId: string, delta: number) => changeQtyStore(tableId, lineId, delta),
    setLineSeat: (lineId: string, seat: number | null) =>
      void updateLineStore(tableId, lineId, { seat }),
    setLineNote: async (lineId: string, note: string) => {
      await updateLineStore(tableId, lineId, { note });
      toast.success("Nota del producto guardada");
    },
    /** Quitar/anular una línea siempre pide motivo: queda en el registro. */
    async removeLine(line: OrderLine) {
      if (
        line.sent &&
        !window.confirm(
          "Esta línea ya está en cocina y puede estar servida. ¿Anularla igual? Queda registrado con tu nombre.",
        )
      )
        return;
      const motivo = window.prompt(
        "¿Por qué se quita esta línea? (queda registrado)",
        line.sent ? "Error de toma" : "",
      );
      if (motivo === null) return;
      if (!motivo.trim()) {
        toast.error("Necesitas indicar un motivo");
        return;
      }
      try {
        await removeLineStore(tableId, line.id, motivo.trim());
        toast.success("Línea quitada");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "No se pudo quitar");
      }
    },
  };
}

export type OrderDetail = ReturnType<typeof useOrderDetail>;
