/* ============================================================================
 * El local siempre visible en la dirección.
 *
 * Las pantallas de trabajo (salón, caja, cocina, informes…) llevan ahora
 * `?sucursal=<local>` en la dirección. Con eso:
 *  - refrescar, compartir o guardar el enlace nunca cambia de local,
 *  - dos pestañas pueden trabajar en dos locales distintos a la vez,
 *  - si alguien pega un enlace de otro local, la app cambia a ese local en
 *    esa pestaña en vez de mezclar los datos.
 * ========================================================================== */

import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { inheritsStoredBranch, isStaffEntryRoute } from "@/lib/sucursal-route";

import { clearPosCache } from "@/lib/pos-cache";
import {
  entrarASucursal,
  limpiarCachesDelNavegador,
  normalizarSlug,
  sucursalActiva,
} from "@/lib/sucursal";

declare global {
  interface Window {
    __orderlySucursalReloading?: boolean;
  }
}

/** Slug que viene en `?sucursal=` (no mira `/c/<slug>`: eso es la carta). */
function slugDelParametro(): string | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search).get("sucursal");
  return q ? normalizarSlug(q) || null : null;
}

export function useSucursalEnLaUrl(): void {
  const href = useRouterState({ select: (s) => s.location.href });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isWorkRoute = inheritsStoredBranch(window.location.pathname);
    const isEntryRoute = isStaffEntryRoute(window.location.pathname);
    const enUrl = slugDelParametro();
    const activa = sucursalActiva();

    // En ingreso/auth, `sucursal` es sólo una pista. El RUT, PIN o correo
    // debe confirmar la asignación antes de tocar la sucursal persistida.
    if (isEntryRoute) return;

    // La landing y las páginas informativas no deben activar una sucursal.
    // También limpiamos enlaces antiguos que todavía lleguen con ?sucursal=.
    if (!isWorkRoute && enUrl) {
      const url = new URL(window.location.href);
      url.searchParams.delete("sucursal");
      window.history.replaceState(window.history.state, "", url.toString());
      return;
    }

    // La dirección manda: esta pestaña pasa a trabajar en ese local.
    if (enUrl) {
      if (activa?.slug !== enUrl) {
        // Una navegación interna no desmonta el store POS ni la cola offline.
        // Limpia caché y reinicia la pestaña antes de permitir que el nuevo
        // local pinte datos del anterior.
        clearPosCache();
        limpiarCachesDelNavegador();
        entrarASucursal({ slug: enUrl, nombre: enUrl });
        clearPosCache();
        if (!window.__orderlySucursalReloading) {
          window.__orderlySucursalReloading = true;
          window.location.reload();
        }
      }
      return;
    }

    // Las páginas públicas no heredan el local del turno: un enlace de otro
    // restaurante debe conservar su propia dirección, sin una sucursal vieja.
    if (!activa?.slug || !inheritsStoredBranch(window.location.pathname)) return;
    const url = new URL(window.location.href);
    url.searchParams.set("sucursal", activa.slug);
    window.history.replaceState(window.history.state, "", url.toString());
  }, [href]);
}
