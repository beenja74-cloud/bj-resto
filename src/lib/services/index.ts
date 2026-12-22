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
import { createCartaService } from "./carta-service";
import { createCocinaService } from "./cocina-service";
import { createPedidoService } from "./pedido-service";
import { createInventarioService } from "./inventario-service";
import { createMesaService } from "./mesa-service";
import { getTenantContext, type TenantContext } from "@/lib/tenant/context";

export function createServices(ctx: TenantContext = getTenantContext()) {
  return {
    ctx,
    caja: createCajaService(ctx),
    mesas: createMesaService(ctx),
    inventario: createInventarioService(ctx),
    pedidos: createPedidoService(ctx),
    cocina: createCocinaService(ctx),
    carta: createCartaService(ctx),
    // Servicios nuevos se agregan acá, nunca dentro de un componente.
  };
}

export type Services = ReturnType<typeof createServices>;

export {
  createCajaService,
  createMesaService,
  createInventarioService,
  createPedidoService,
  createCocinaService,
  createCartaService,
};
export type { CajaService } from "./caja-service";
export type { MesaService } from "./mesa-service";
export type { InventarioService } from "./inventario-service";
export type { PedidoService } from "./pedido-service";
export type { CocinaService } from "./cocina-service";
export type { CartaService } from "./carta-service";
