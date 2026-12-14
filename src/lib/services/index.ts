/**
 * Un solo import para hablar con la base desde cualquier pantalla:
 *
 *   const { caja, mesas, inventario } = createServices();
 *   await caja.abrirTurno(20000);
 *
 * Todos los servicios comparten el mismo contexto de local, así que ninguno
 * puede quedarse leyendo datos de otro restaurante. Para los tests basta con
 * pasar un contexto falso.
 */

import { createCajaService } from "./caja-service";
import { createInventarioService } from "./inventario-service";
import { createMesaService } from "./mesa-service";
import { getTenantContext, type TenantContext } from "@/lib/tenant/context";

export function createServices(ctx: TenantContext = getTenantContext()) {
  return {
    ctx,
    caja: createCajaService(ctx),
    mesas: createMesaService(ctx),
    inventario: createInventarioService(ctx),
    // Servicios nuevos se agregan acá, nunca dentro de un componente.
  };
}

export type Services = ReturnType<typeof createServices>;

export { createCajaService, createMesaService, createInventarioService };
export type { CajaService } from "./caja-service";
export type { MesaService } from "./mesa-service";
export type { InventarioService } from "./inventario-service";
