/* ============================================================================
 * Capa SaaS: restaurantes, sucursales y días de servicio.
 *
 * Cada sucursal funciona con "planes diarios": si el día de hoy está pagado
 * (o regalado) y la sucursal está encendida, el sistema opera normalmente.
 * Si no, la app se bloquea con un aviso.
 *
 * Fase 6 (administración): la implementación vive separada por dominio en
 * `src/lib/saas/` — núcleo, equipo, público, planes, cuentas, registros y
 * accesos. Este archivo es sólo el barrel compatible; no agregues lógica
 * aquí, agrégala en el archivo del dominio que corresponda.
 * ========================================================================== */

export * from "./saas/nucleo";
export * from "./saas/equipo";
export * from "./saas/publico";
export * from "./saas/planes";
export * from "./saas/cuentas";
export * from "./saas/registros";
export * from "./saas/accesos";
