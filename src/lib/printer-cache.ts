/**
 * Copia local de las impresoras configuradas.
 *
 * La configuración vive en la nube, pero la impresión NO puede depender de
 * internet: la comanda de cocina y la boleta salen por LAN / Bluetooth / USB
 * desde el propio dispositivo. Guardamos la última configuración conocida para
 * poder imprimir igual durante un corte.
 */

import type { PrinterProfile } from "@/lib/printers";

import { tenantKey } from "@/lib/tenant-storage";

const KEY = () => tenantKey("orderly-printers-cache");

export function cachePrinters(profiles: PrinterProfile[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY(), JSON.stringify(profiles));
  } catch {
    /* cuota llena: se seguirá imprimiendo por el diálogo del navegador */
  }
}

export function cachedPrinters(): PrinterProfile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY());
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PrinterProfile[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
