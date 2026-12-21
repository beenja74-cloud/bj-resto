/* ============================================================================
 * ¿En qué sucursal está trabajando este navegador?
 *
 * Un solo lugar decide la respuesta, porque de ella depende TODO lo que la
 * base entrega (personal, mesas, cobros, carta). El orden es:
 *
 *   1. La dirección: la carta pública por sucursal vive en `/c/<sucursal>`
 *      (los QR de cada local apuntan ahí) y también se acepta `?sucursal=`.
 *   2. La sucursal en la que entró el dueño del software desde `/saas`.
 *   3. Nada: la base usa la sucursal de esta instalación.
 *
 * El resultado viaja en la cabecera `x-pos-sucursal` de cada consulta
 * (ver `src/integrations/supabase/client.ts`), así dos locales nunca cruzan
 * datos ni PIN.
 *
 * Este archivo no importa el cliente de Supabase a propósito: lo usa el propio
 * cliente y una importación cruzada rompería el arranque.
 * ========================================================================== */

const CLAVE_SUCURSAL = "saas.sucursal";

export interface SucursalActiva {
  slug: string;
  nombre: string;
}

/** Normaliza un slug: minúsculas, sin espacios ni caracteres raros. */
export function normalizarSlug(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

/**
 * Sucursal elegida a mano (dueño del software entrando a un local).
 *
 * Se guarda por PESTAÑA (sessionStorage) y además en el equipo
 * (localStorage) como respaldo. Así se pueden tener dos locales abiertos en
 * dos pestañas del mismo computador sin que se mezclen mesas ni cobros.
 */
export function sucursalActiva(): SucursalActiva | null {
  if (typeof window === "undefined") return null;
  const leer = (s: Storage | undefined) => {
    try {
      const raw = s?.getItem(CLAVE_SUCURSAL);
      return raw ? (JSON.parse(raw) as SucursalActiva) : null;
    } catch {
      return null;
    }
  };
  return leer(window.sessionStorage) ?? leer(window.localStorage);
}

export function entrarASucursal(s: SucursalActiva): void {
  const anterior = sucursalActiva();
  try {
    window.sessionStorage.setItem(CLAVE_SUCURSAL, JSON.stringify(s));
    window.localStorage.setItem(CLAVE_SUCURSAL, JSON.stringify(s));
  } catch {
    /* sin almacenamiento seguimos con la sucursal de la instalación */
  }
  if (anterior?.slug !== s.slug) avisarCambioDeTenant();
}

export function salirDeSucursal(): void {
  const anterior = sucursalActiva();
  try {
    window.sessionStorage.removeItem(CLAVE_SUCURSAL);
    window.localStorage.removeItem(CLAVE_SUCURSAL);
  } catch {
    /* nada que limpiar */
  }
  if (anterior) avisarCambioDeTenant();
}

function avisarCambioDeTenant(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("bjresto:tenant-change"));
}

/**
 * Cambiar de local SIEMPRE recarga la página.
 *
 * Las mesas, la carta, la caja y las propinas viven en memoria mientras la
 * pestaña está abierta. Si sólo navegáramos, el local nuevo mostraría por unos
 * segundos los datos del anterior (o los mezclaría). Recargar deja la memoria
 * en blanco y todas las consultas salen ya con el local correcto.
 */
export function irASucursal(s: SucursalActiva, destino = "/dashboard"): void {
  entrarASucursal(s);
  limpiarCachesDelNavegador();
  if (typeof window !== "undefined") window.location.assign(destino);
}

/**
 * Borra explícitamente lo que sobrevive a una recarga.
 *
 * Recargar limpia la memoria, pero no la caché del navegador ni la de un
 * Service Worker. Si mañana se agrega uno (o una caché de consultas
 * persistente), el aislamiento no debe depender de "recargar borra todo".
 */
export function limpiarCachesDelNavegador(): void {
  if (typeof window === "undefined") return;
  // La caché POS se lee con una llave por sucursal, pero eliminamos también la
  // llave histórica sin sufijo para proteger instalaciones antiguas.
  try {
    window.localStorage.removeItem("orderly-pos-cache");
  } catch {
    /* almacenamiento no disponible */
  }
  try {
    const w = window as unknown as { __queryClient?: { clear: () => void } };
    w.__queryClient?.clear();
  } catch {
    /* sin caché de consultas */
  }
  try {
    if ("caches" in window) {
      void caches.keys().then((names) => Promise.all(names.map((n) => caches.delete(n))));
    }
  } catch {
    /* el navegador no expone Cache Storage */
  }
}

/** Salir del local y volver al panel general, también con la memoria limpia. */
export function volverAlPanel(destino = "/equipo"): void {
  salirDeSucursal();
  if (typeof window !== "undefined") window.location.assign(destino);
}

/** Sucursal de la dirección actual (`/carta/<slug>`, `/c/<slug>` o `?sucursal=`). */
export function sucursalDeLaUrl(): string | null {
  if (typeof window === "undefined") return null;
  const path = window.location.pathname.match(/^\/(?:c|carta)\/([^/?#]+)/);
  if (path?.[1]) return normalizarSlug(decodeURIComponent(path[1])) || null;
  const q = new URLSearchParams(window.location.search).get("sucursal");
  return q ? normalizarSlug(q) || null : null;
}

/**
 * Slug que debe viajar en la cabecera de cada consulta.
 * La dirección manda sobre la sucursal guardada: un QR de otro local no debe
 * quedar contaminado por la sucursal que este equipo tenía abierta.
 */
export function sucursalSlug(): string | null {
  return sucursalDeLaUrl() ?? sucursalActiva()?.slug ?? null;
}

/**
 * Deja fija la sucursal que venía en la dirección (`/c/<slug>` o
 * `?sucursal=<slug>`). Así, cuando alguien abre el enlace de su local y luego
 * navega a otra pantalla (garzón, caja, cocina, panel del jefe), sigue dentro
 * del mismo restaurante aunque el `?sucursal=` ya no esté en la dirección.
 */
export function fijarSucursalDeLaUrl(): void {
  const slug = sucursalDeLaUrl();
  if (!slug) return;
  const actual = sucursalActiva();
  if (actual?.slug === slug) return;
  entrarASucursal({ slug, nombre: actual?.slug === slug ? actual.nombre : slug });
}

/**
 * Igual que `fijarSucursalDeLaUrl`, pero además confirma contra el catálogo
 * server-side que el local está activo y no archivado antes de dejarlo fijo.
 *
 * Sin esto, alguien que invente `/c/<local-que-no-existe>` deja la app en un
 * estado raro: el servidor igual lo frena, pero es mejor fallar temprano y
 * decirlo claro. Devuelve `true` si el local quedó fijado.
 */
export async function fijarSucursalDeLaUrlVerificada(): Promise<boolean> {
  const slug = sucursalDeLaUrl();
  if (!slug) return false;

  try {
    // Import dinámico: este archivo lo usa el propio cliente de la base y una
    // importación estática rompería el arranque.
    const { supabase } = await import("@/integrations/supabase/client");
    const { data, error } = await supabase.rpc("saas_sucursales_publicas");
    const filas = data as
      | {
          slug?: string;
          activa?: boolean;
          nombre?: string;
          archivada?: boolean;
          restaurante_archivado?: boolean;
        }[]
      | null;
    const fila = filas?.find((item) => item.slug === slug);
    if (
      error ||
      !fila ||
      fila.activa !== true ||
      fila.archivada !== false ||
      fila.restaurante_archivado !== false
    ) {
      return false;
    }
    entrarASucursal({ slug, nombre: fila.nombre ?? slug });
    return true;
  } catch {
    // No se fija ni se habilita una sucursal si el estado no pudo comprobarse.
    return false;
  }
}
