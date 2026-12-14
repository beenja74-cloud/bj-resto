/* ============================================================
 * Branding en impresiones.
 *
 * Nombre del local, logo y textos que salen en boletas, precuentas
 * y detalles de consumo. Se guarda en el equipo (localStorage) para
 * que cada terminal imprima con la identidad del local aunque no
 * tenga sesión de administrador abierta.
 * ========================================================== */

import { useEffect, useState } from "react";

export interface Branding {
  /** Nombre grande arriba del ticket. */
  business: string;
  /** Línea bajo el nombre: dirección, teléfono, RUT… */
  subheader: string;
  /** Mensaje de despedida al pie. */
  footer: string;
  /** Logo (URL) para las impresiones por navegador. */
  logoUrl: string;
}

export const DEFAULT_BRANDING: Branding = {
  business: "BJresto · Restaurante",
  subheader: "",
  footer: "¡Gracias por tu visita!",
  logoUrl: "",
};

const KEY = "pos.branding.v1";
const listeners = new Set<(b: Branding) => void>();
let cache: Branding | null = null;

export function getBranding(): Branding {
  if (cache) return cache;
  if (typeof window === "undefined") return DEFAULT_BRANDING;
  try {
    const raw = window.localStorage.getItem(KEY);
    cache = raw
      ? { ...DEFAULT_BRANDING, ...(JSON.parse(raw) as Partial<Branding>) }
      : DEFAULT_BRANDING;
  } catch {
    cache = DEFAULT_BRANDING;
  }
  return cache;
}

export function setBranding(patch: Partial<Branding>): Branding {
  const next = { ...getBranding(), ...patch };
  cache = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* almacenamiento lleno o bloqueado: el cambio igual vale en esta sesión */
    }
  }
  listeners.forEach((fn) => fn(next));
  return next;
}

/** Branding reactivo: se re-renderiza cuando el admin lo edita. */
export function useBranding(): Branding {
  const [value, setValue] = useState<Branding>(DEFAULT_BRANDING);
  useEffect(() => {
    setValue(getBranding());
    const fn = (b: Branding) => setValue(b);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return value;
}
