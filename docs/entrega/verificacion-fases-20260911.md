# Verificación de Fases 1 y 2

**Fecha:** 11 de septiembre de 2026  
**Proyecto Supabase:** `nvbrgayfxauqbzwhynmb`  
**Resultado:** aprobado para continuar en staging; no es aprobación de producción definitiva.

## Verificación local

| Control                 | Resultado                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| Estructura Supabase     | Aprobada: 46 migraciones canónicas, 3 fixtures demo, 0 archivos opcionales de sucursal       |
| Contrato Fase 1         | Aprobado: outbox, claim concurrente, locks, expiración, reconciliación y cola offline        |
| Contrato worker         | Aprobado: reintentos, finalización, autenticación, payload sanitizado y exclusión de precios |
| Flujo multi-restaurante | Aprobado: 3 sucursales, sin cruces, caja cross-tenant rechazada, cola offline aislada        |
| TypeScript              | Aprobado                                                                                     |
| Vitest                  | Aprobado: 133 pruebas en 14 archivos                                                         |
| Build Vite              | Aprobado; advertencia PWA no bloqueante sobre glob sin coincidencias                         |

## Verificación remota en Supabase

Se confirmó la existencia de las tablas `pos_command_outbox` y `pos_branch_job_locks`, los cinco índices de idempotencia por sucursal de pedidos, líneas y caja, y el trigger `trg_pos_order_line_server_price`.

También se confirmó la existencia de las funciones `pos_outbox_claim`, `pos_outbox_complete`, `pos_outbox_fail`, `pos_expire_demo_restaurants`, `pos_reconcile_active_branches`, `pos_cleanup_outbox`, `pos_order_line_create` y `pos_apply_server_menu_price`.

## Precios

La Fase 2 mantiene PostgreSQL como autoridad: el trigger de líneas obtiene nombre y precio desde `menu_items`; el cliente no fija el precio efectivo. El worker del outbox no transmite precios ni importes.

## Pendientes que no se simulan localmente

Continúan pendientes el despliegue del worker con webhook de staging, las pruebas de doble worker y sesiones autenticadas independientes, el doble clic de cobro, restore de backup, pruebas móviles y la revisión final de Auth.
