/**
 * Puerta única de todo lo que depende del local.
 *
 *   import { getTenantContext, createServices } from "@/lib/tenant";       // app
 *   import { withTenant } from "@/lib/tenant/withTenant";                  // servidor
 *
 * `withTenant` NO se re-exporta acá a propósito: vive sólo en el servidor y
 * exportarlo desde el mismo archivo que usa la app arrastraría el cliente con
 * llave de servicio al navegador.
 */

export { getTenantContext } from "./context";
export type { TenantContext } from "./context";
export { createServices } from "../services";
export type { Services } from "../services";
export { tenantKey } from "../tenant-storage";
