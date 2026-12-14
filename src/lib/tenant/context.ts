/* ============================================================================
 * Contexto del local (frontend).
 *
 * Un solo objeto con TODO lo que identifica «dónde y quién soy» en este
 * navegador: el local abierto, el turno, el equipo y el cliente de base de
 * datos que ya manda las cabeceras `x-pos-*`.
 *
 * Antes cada pantalla importaba `sucursalSlug()`, `getPosToken()`,
 * `deviceId()`, `tenantKey()` y `supabase` por separado. Ahora se pide una vez
 * y viene todo resuelto.
 * ========================================================================== */

import { supabase } from "@/integrations/supabase/client";
import { deviceId, deviceName } from "@/lib/device";
import { getPosToken } from "@/lib/pos-session";
import { sucursalActiva, sucursalSlug } from "@/lib/sucursal";
import { tenantKey } from "@/lib/tenant-storage";

export interface TenantContext {
  /** Local abierto en esta pestaña (`null` = el de la instalación). */
  slug: string | null;
  nombre: string | null;
  /** Token del turno; `null` si nadie ingresó todavía. */
  token: string | null;
  deviceId: string;
  deviceName: string;
  /** Cliente de base de datos con las cabeceras del local ya puestas. */
  db: typeof supabase;
  /** Llave de almacenamiento con el local pegado (reemplaza a `tenantKey`). */
  key: (base: string) => string;
}

export function getTenantContext(): TenantContext {
  const activa = sucursalActiva();
  const slug = sucursalSlug();
  return {
    slug,
    nombre: activa?.slug === slug ? (activa?.nombre ?? null) : (slug ?? null),
    token: getPosToken(),
    deviceId: safe(deviceId, "servidor"),
    deviceName: safe(deviceName, "Servidor"),
    db: supabase,
    key: tenantKey,
  };
}

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
