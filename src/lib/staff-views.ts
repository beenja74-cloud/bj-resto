import type { ViewKey } from "@/lib/access";

/**
 * Cálculo puro de vistas al alternar una: "Caja y pagos" (completa) y
 * "Cobrar mis mesas" (limitada) son excluyentes entre sí.
 *
 * Vive aparte del panel porque ahora el equipo y sus permisos se administran
 * desde el panel del servicio (`/saas`), no desde dentro del restaurante.
 */
export function nextViews(views: ViewKey[], view: ViewKey): ViewKey[] {
  const opposite: Partial<Record<ViewKey, ViewKey>> = {
    caja: "caja_propia",
    caja_propia: "caja",
  };
  return views.includes(view)
    ? views.filter((v) => v !== view)
    : [...views.filter((v) => v !== opposite[view]), view];
}
