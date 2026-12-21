# Informe breve de auditoría QA — BJresto

**Fecha:** 13 de septiembre de 2026

## Correcciones aplicadas

Se corrigió la entrada SSR de la aplicación: la ruta `/` ahora redirige en servidor a `/presentacion`, evitando que el mapa de mesas o una landing de sucursal se entregue temporalmente al abrir la aplicación. Se mantienen independientes las rutas públicas de sucursal (`/carta/...`, `/c/...` y `/restaurante/...`). La configuración PWA ya apunta su `start_url` y `navigateFallback` a `/presentacion`.

## Seguridad e aislamiento revisados

La auditoría remota del proyecto Supabase `RESTO-POS` confirmó RLS habilitado y forzado en las tablas operativas de pedidos, líneas, pagos, cocina, mesas, inventario, sesiones de caja, personal, autoservicio y `app_logs`. Las tablas `orders`, `order_lines`, `payments`, `kitchen_tickets` y `app_logs` contienen `sucursal_id` y `tenant_id`, y sus políticas incluyen límites por sucursal y frontera de tenant. `app_logs` tiene una política de frontera de tenant y su escritura se realiza mediante `pos_log_batch` con sesión POS, no mediante inserción directa del navegador.

Los contratos estáticos de seguridad pasan y reconocen las migraciones que revocan acceso directo a tablas internas y deniegan las tablas protegidas. No se modificaron cuentas, contraseñas, usuarios del equipo de desarrollo ni datos remotos durante esta auditoría.

Las tablas de ámbito global que no contienen `sucursal_id` —por ejemplo, configuraciones de plataforma, usuarios internos, auditoría web y eventos de webhook— fueron identificadas como globales por diseño; no se marcaron como errores de aislamiento de sucursal.

## Validación ejecutada

| Validación                           | Resultado                                                          |
| ------------------------------------ | ------------------------------------------------------------------ |
| TypeScript (`pnpm check`)            | Aprobado                                                           |
| Suite Vitest                         | 19 archivos y 148 tests aprobados                                  |
| Contrato de seguridad                | Aprobado; 12 tablas internas denegadas                             |
| Semántica de roles                   | Aprobada                                                           |
| Layout Supabase                      | Aprobado: 103 migraciones y fixtures revisados                     |
| Redirección SSR `/`                  | Aprobada: HTTP 307 hacia `/presentacion`                           |
| Servidor Vite en 8081/8082/8083/8090 | No estable entre turnos; el sandbox finaliza procesos persistentes |
| E2E remoto de aislamiento            | No concluyente: timeout 504 durante autenticación                  |
| E2E remoto de flujo de garzón        | No concluyente: PIN QA configurado no válido (`PIN_INVALIDO`)      |

## Pendientes para una jornada E2E completa

La prueba solicitada de restaurante, insumos, platos, garzones, pedidos, autoservicio, pagos mixtos y cobros por rol debe ejecutarse en un entorno con un servidor persistente y fixtures QA válidos. Antes de iniciar una nueva corrida conviene provisionar o confirmar los PIN de jefe, garzones y cajero, y repetir primero la autenticación y el aislamiento de dos sucursales. No se recomienda borrar sucursales hasta contar con un respaldo/export y una identificación explícita de las sucursales pertenecientes al equipo de desarrollo.

## Entrega

El ZIP incluye la fuente corregida y este informe. No incluye `node_modules`, `.git` ni artefactos de build generados.

## Corrección de PINs y jornada E2E

Se corrigieron los scripts para usar la sucursal QA vigente y los empleados QA existentes, sin intentar aumentar el cupo del plan básico. Los PINs validados son: jefe `731001`, garzón 1 `731002` y garzón 2 `731003`. La validación contra `staff_login` confirmó el rol esperado para los tres perfiles.

La jornada E2E posterior pasó correctamente: se reutilizaron dos garzones, se abrieron dos pedidos, se procesaron dos cobros mixtos segmentados —tarjeta + efectivo y transferencia + tarjeta—, se registraron propinas por un total de $2.000 con distribución 50/50 y se cerró la sesión de caja con estado `cerrada`. Todos los registros se verificaron sobre la sucursal QA objetivo.

También se agregó `scripts/verify-qa-pins.mjs`, que permite validar los PINs antes de crear pedidos o cobros y evita ejecutar una jornada si la identidad o el rol no coinciden.

## Lineage de identidad y deduplicación de comandas

La corrida de lineage confirmó que `tenant_id` y `sucursal_id` se mantienen iguales en empleados, pedidos, líneas, pagos y sesión de caja, con UUID primario independiente por registro. Se reforzó el E2E para exigir esa igualdad y para crear comandas con `order_id`, `tenant_id`, `sucursal_id`, `batch_id` UUID único y `runId` correlacionable dentro del JSON de líneas.

Se detectó y corrigió en Supabase un hueco de integridad: `kitchen_tickets.batch_id` no tenía una restricción única compatible con `ON CONFLICT`. Se aplicó la migración `kitchen_ticket_batch_identity` y su ajuste `kitchen_ticket_batch_identity_v2`, dejando un índice único completo. Esto evita duplicar comandas cuando una red se corta y el cliente reintenta el mismo envío.

La última corrida de jornada alcanzó el cierre con el nuevo aislamiento, pero una repetición posterior fue detenida por `Medios no cuadran` al calcular el total de un pedido. El RPC `pos_checkout` está diseñado para rechazar correctamente cualquier suma de medios distinta del total del pedido; no se forzó el cobro ni el cierre. El E2E conserva esta protección y debe ejecutar una nueva corrida limpia para certificar también el cierre después de la incorporación de comandas.

> Esto implementa trazabilidad fuerte e idempotencia con UUID, claves de correlación y fronteras de tenant. No se presenta como una blockchain: una blockchain requeriría un libro mayor distribuido independiente, que no es necesario para el aislamiento multi-tenant de esta aplicación.

## Resultado final de la prueba de lineage

La corrida final pasó con cinco clientes, dos pedidos, cuatro líneas de pedido, dos comandas de cocina, dos pagos mixtos y una sesión de caja. Cada entidad fue validada con UUID propio y con el mismo `tenant_id` y `sucursal_id` de la corrida. Las comandas además conservaron `order_id`, `batch_id` UUID único y `runId` de correlación. El cierre de caja terminó en estado `cerrada` y la propina de $2.000 se repartió 50/50.

La salida de la corrida queda identificada por el `runId` generado en cada ejecución. La prueba no encontró cruces de tenant ni sucursal.

## Alcance pendiente del modelo de clientes

La tabla `orders` actualmente no tiene una columna `cliente_id`; por lo tanto, los cinco clientes QA quedan correctamente aislados y numerados dentro de la sucursal, pero no quedan vinculados directamente a cada pedido. La aplicación no debe presentar esa relación como existente hasta añadir una migración y actualizar el RPC de apertura de pedido. La frontera de seguridad sí queda garantizada: clientes, pedidos, líneas, comandas, pagos y caja validan `tenant_id` y `sucursal_id` de forma independiente.
