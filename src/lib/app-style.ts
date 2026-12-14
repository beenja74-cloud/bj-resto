/* ============================================================
 * Configuración visual general del local (compartida por todos los equipos).
 *
 * Se guarda en la fila única de `carta_theme`, junto a la personalización de
 * la carta: el estilo visual (Clásico / Vidrio / Spatial) y el orden de los
 * módulos de la barra lateral. Lo que deja el admin lo ven todas las tablets
 * y también la carta pública.
 *
 * Siempre hay copia en el navegador: así la app abre con el estilo correcto
 * al instante, sin esperar a la red, y funciona sin internet.
 * ========================================================== */

import { supabase } from "@/integrations/supabase/client";
import type { Skin } from "@/lib/use-skin";

export const SKIN_CACHE_KEY = "orderly-skin";
export const NAV_ORDER_CACHE_KEY = "orderly-nav-order";

export interface AppStyleConfig {
  skin: Skin | null;
  navOrder: string[] | null;
}

function isSkin(value: unknown): value is Skin {
  return (
    value === "neobrutal" || value === "glass" || value === "spatial" || value === "skeuo-tech"
  );
}

/** Lee la configuración general del local. Nunca lanza. */
export async function fetchAppStyle(): Promise<AppStyleConfig> {
  try {
    const { data, error } = await supabase
      .from("carta_theme")
      .select("app_skin, nav_order")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return { skin: null, navOrder: null };
    const row = data as Record<string, unknown>;
    const order = row["nav_order"];
    return {
      skin: isSkin(row["app_skin"]) ? row["app_skin"] : null,
      navOrder: Array.isArray(order)
        ? order.filter((v): v is string => typeof v === "string")
        : null,
    };
  } catch {
    return { skin: null, navOrder: null };
  }
}

/**
 * Guarda un cambio en la configuración general. Devuelve `true` si la base lo
 * aceptó (sólo el admin tiene permiso); si no, el cambio queda en el equipo.
 */
export async function saveAppStyle(patch: { skin?: Skin; navOrder?: string[] }): Promise<boolean> {
  const row: Record<string, unknown> = {};
  if (patch.skin) row["app_skin"] = patch.skin;
  if (patch.navOrder) row["nav_order"] = patch.navOrder;
  if (Object.keys(row).length === 0) return true;
  try {
    const { error } = await supabase.from("carta_theme").update(row).eq("id", 1);
    return !error;
  } catch {
    return false;
  }
}

export function cacheGet<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function cacheSet(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  } catch {
    /* almacenamiento bloqueado */
  }
}
