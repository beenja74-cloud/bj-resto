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
import { sucursalSlug } from "@/lib/sucursal";

function key(branchSlug?: string | null): string | null {
  const resolvedSlug = branchSlug === undefined ? sucursalSlug() : branchSlug;
  return resolvedSlug ? tenantKey(`orderly-printers-cache:${resolvedSlug}`) : null;
}

export function cachePrinters(profiles: PrinterProfile[], branchSlug?: string | null) {
  const cacheKey = key(branchSlug);
  if (typeof window === "undefined" || !cacheKey) return;
  try {
    window.localStorage.setItem(cacheKey, JSON.stringify(profiles));
  } catch {
    /* cuota llena: se seguirá imprimiendo por el diálogo del navegador */
  }
}

export function cachedPrinters(branchSlug?: string | null): PrinterProfile[] {
  const cacheKey = key(branchSlug);
  if (typeof window === "undefined" || !cacheKey) return [];
  try {
    const raw = window.localStorage.getItem(cacheKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PrinterProfile[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
