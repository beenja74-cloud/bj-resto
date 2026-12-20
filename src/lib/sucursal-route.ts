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

export function inheritsStoredBranch(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return WORK_ROUTES.has(path) || /^\/pedido\/[^/]+$/.test(path);
}
