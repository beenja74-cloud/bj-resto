/* ============================================================================
 * Un cajón por local.
 *
 * Todo lo que el navegador guarda de la operación (turno, sesión del personal,
 * caché de mesas, cuentas divididas, cola sin internet, impresoras) se guarda
 * con el nombre del local pegado a la llave. Así, si el mismo equipo o la misma
 * pestaña cambia de sucursal, jamás lee mesas, pedidos ni dinero del otro local.
 * ========================================================================== */

import { sucursalSlug } from "@/lib/sucursal";

export function tenantKey(base: string): string {
  const slug = sucursalSlug();
  return slug ? `${base}::${slug}` : base;
}
