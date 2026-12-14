/**
 * Impresión inmediata de la comanda de cocina.
 *
 * Regla del local: la cocina se entera del pedido en el momento, con o sin
 * internet. El registro en la nube (kitchen_tickets) sirve para la pantalla y
 * los reportes, pero el papel sale por LAN / Bluetooth / USB desde el mismo
 * dispositivo del garzón, sin pasar por el servidor.
 */

import { cachedPrinters } from "@/lib/printer-cache";
import { deviceName } from "@/lib/device";
import { isOffline } from "@/lib/offline-queue";
import { pickProfile, printTextDocVia, type DocKind, type TextDoc } from "@/lib/printers";

export interface KitchenPrintLine {
  name: string;
  qty: number;
  note?: string | null;
  priority?: string | null;
  seat?: number | null;
}

export interface KitchenPrintBatch {
  station: string;
  tableCode: string;
  waiterName?: string | null;
  lines: KitchenPrintLine[];
  batchId: string;
  at: string;
}

export function kitchenDoc(batch: KitchenPrintBatch): TextDoc {
  const hora = new Date(batch.at).toLocaleTimeString("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const lines: TextDoc["lines"] = [
    { type: "text", value: `Hora: ${hora}` },
    { type: "text", value: `Garzón: ${batch.waiterName ?? "—"}` },
    { type: "text", value: `Equipo: ${deviceName()}` },
    { type: "rule" },
  ];
  for (const l of batch.lines) {
    lines.push({ type: "big", left: `${l.qty} x ${l.name}`, right: l.seat ? `S${l.seat}` : "" });
    if (l.note) lines.push({ type: "text", value: `   ${l.note}` });
    if (l.priority && l.priority !== "normal")
      lines.push({ type: "text", value: `   ** ${l.priority.toUpperCase()} **` });
  }
  lines.push({ type: "rule" });
  lines.push({ type: "text", value: `Folio: ${batch.batchId.slice(0, 8).toUpperCase()}` });
  if (isOffline())
    lines.push({ type: "text", value: "SIN CONEXIÓN · se sincroniza al volver la señal" });

  return {
    title: `COMANDA ${batch.station.toUpperCase()}`,
    subtitle: `Mesa ${batch.tableCode}`,
    lines,
    footer: "Preparar en orden de llegada",
  };
}

/**
 * Imprime la comanda al instante. Nunca lanza: si no hay impresora o falla el
 * transporte, el pedido igual queda tomado (el papel es un extra, no un freno).
 */
export async function printKitchenBatch(batch: KitchenPrintBatch): Promise<void> {
  try {
    const doc: DocKind = batch.station === "barra" ? "comanda_barra" : "comanda_cocina";
    const profiles = cachedPrinters().filter((p) => p.active && p.roles.includes(doc));
    const profile = pickProfile(profiles.length > 0 ? profiles : cachedPrinters(), doc);
    // Sin impresora configurada para comandas no abrimos el diálogo del
    // navegador: interrumpiría la toma de pedido en la tablet.
    if (!profile || profile.transport === "navegador") return;
    await printTextDocVia(profile, kitchenDoc(batch));
  } catch {
    /* la comanda ya quedó registrada; el papel se reintenta a mano */
  }
}
