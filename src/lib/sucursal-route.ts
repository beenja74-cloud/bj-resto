/** Only work screens inherit the stored branch into their shareable URL. */
const WORK_ROUTES = new Set([
  "/acceso",
  "/auth",
  "/ingreso",
  "/admin",
  "/caja",
  "/carta-qr",
  "/cocina",
  "/cocina-tv",
  "/cortes",
  "/dashboard",
  "/finanzas",
  "/garzon",
  "/impresoras",
  "/inventario",
  "/menu",
  "/premios",
]);

const ENTRY_ROUTES = new Set(["/entrar", "/acceso", "/auth", "/ingreso"]);

export function inheritsStoredBranch(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return WORK_ROUTES.has(path) || /^\/pedido\/[^/]+$/.test(path);
}

/** Entry URLs may carry a branch hint, but never inherit a previous branch. */
export function isStaffEntryRoute(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return ENTRY_ROUTES.has(path);
}
