const LAST_SAFE_ROUTE_KEY = "bjresto:last-safe-route";

const SAFE_EXACT_PATHS = new Set([
  "/",
  "/acerca-de",
  "/agradecimientos",
  "/como-funciona",
  "/contacto",
  "/demo",
  "/diferencia",
  "/elproducto",
  "/equipo",
  "/finanzas",
  "/inventario",
  "/menu",
  "/para-agentes",
  "/preguntasfrecuentes",
  "/presentacion",
  "/privacidad",
  "/retornodeinversion",
  "/saas",
  "/terminos",
  "/trabaja-con-nosotros",
  "/tumarca",
  "/app/mesas",
  "/admin",
  "/caja",
  "/cocina",
  "/cocina-tv",
  "/cortes",
  "/dashboard",
  "/garzon",
  "/impresoras",
  "/logs",
  "/premios",
]);

const SAFE_PREFIXES = ["/carta/", "/c/", "/restaurante/"];
const BLOCKED_PREFIXES = ["/entrar", "/acceso", "/auth", "/reset-password", "/pedido/"];

export function isSafeRoute(pathname: string): boolean {
  const path = pathname.split("?")[0]?.replace(/\/+$/, "") || "/";
  if (BLOCKED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return false;
  }
  return SAFE_EXACT_PATHS.has(path) || SAFE_PREFIXES.some((prefix) => path.startsWith(prefix));
}

export function rememberSafeRoute(pathname: string): void {
  if (typeof window === "undefined" || !isSafeRoute(pathname)) return;
  try {
    window.localStorage.setItem(LAST_SAFE_ROUTE_KEY, pathname.split("?")[0] || "/");
  } catch {
    // El sitio sigue funcionando aunque el navegador bloquee el almacenamiento.
  }
}

export function readLastSafeRoute(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const route = window.localStorage.getItem(LAST_SAFE_ROUTE_KEY);
    return route && isSafeRoute(route) ? route : null;
  } catch {
    return null;
  }
}

export const DEFAULT_SAFE_ROUTE = "/presentacion";
