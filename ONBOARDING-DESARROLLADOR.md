# BJresto — Guía de incorporación para desarrolladores

## 1. Propósito del proyecto

BJresto es un POS SaaS para restaurantes, cafés, bares y locales con una o más sucursales. El límite de aislamiento operativo es `sucursal_id`. Cada sucursal separa carta, branding, mesas, personal, pedidos, cocina, caja, pagos, cachés, sesiones, cola offline, impresoras y fotos.

La aplicación usa TanStack Start, React, TypeScript, Vite y Supabase PostgreSQL. La autoridad real de autorización, integridad, precios y operaciones críticas reside en PostgreSQL mediante RLS, triggers y funciones `SECURITY DEFINER`. El navegador es una segunda barrera de contexto, no la autoridad final.

## 2. Estado actual al incorporarse

Las Fases 1 a 4 están implementadas en el proyecto remoto `nvbrgayfxauqbzwhynmb`.

| Área                     | Estado                                                          |
| ------------------------ | --------------------------------------------------------------- |
| Multi-tenant y seguridad | Implementado; continuar validando en staging                    |
| Escalamiento horizontal  | Outbox, leases, claim concurrente y locks implementados         |
| Automatización           | Expiración de demos, reconciliación y limpieza programadas      |
| Idempotencia             | Pedidos, líneas, caja y pagos con claves o contratos existentes |
| Precios                  | Nombre y precio base de líneas resueltos por PostgreSQL         |
| Frontend/offline         | Alta de líneas conectada a RPC server-side con `client_key`     |
| Worker                   | Edge Function activa, JWT obligatorio, modo `internal_staging`  |
| Auditoría worker         | `pos_outbox_worker_audit`, sólo `service_role`                  |
| Producción definitiva    | No aprobada todavía                                             |

El siguiente trabajo prioritario es el E2E protegido en staging: dos sesiones autenticadas, doble clic, reintentos, red intermitente, dos dispositivos y cero cruces o duplicados.

## 3. Inicio rápido

```sh
pnpm install
pnpm dev
```

Si `pnpm install` detiene scripts de dependencias por la política local, no cambies la política a ciegas: usa los binarios ya instalados para validar:

```sh
node_modules/.bin/tsc --noEmit
node_modules/.bin/vitest run
node_modules/.bin/vite build
```

La vista previa puede levantarse en un puerto alternativo:

```sh
node_modules/.bin/vite dev --host 0.0.0.0 --port 4173
```

## 4. Validación obligatoria antes de entregar cambios

```sh
node scripts/verify-supabase-layout.mjs
node scripts/verify-scale-contract.mjs
node scripts/verify-outbox-worker.mjs
node scripts/verify-phase3-contract.mjs
node scripts/test-multi-restaurant-flow.mjs
node_modules/.bin/tsc --noEmit
node_modules/.bin/vitest run
node_modules/.bin/vite build
```

El resultado esperado incluye 48 migraciones canónicas revisadas, flujo multi-restaurante sin cruces, TypeScript aprobado, build aprobado y la suite vigente aprobada. La advertencia PWA sobre un patrón glob sin archivos coincidentes es conocida y no bloqueante.

## 5. Reglas de Supabase y migraciones

`supabase/migrations/` es la única historia canónica ejecutable sobre una base existente. Para modificar una función, índice, trigger, RLS o tabla ya aplicada, crear una migración nueva; nunca editar una migración histórica para cambiar su significado y nunca repetirla remotamente.

Antes de aplicar una migración:

1. Leer `supabase/README.md`.
2. Revisar dependencias y firmas existentes.
3. Crear el archivo en `supabase/migrations/`.
4. Ejecutar el verificador de layout.
5. Aplicar sólo la migración pendiente en staging/remoto autorizado.
6. Consultar la estructura remota con lecturas limitadas.
7. Actualizar roadmap y estado.

Nunca ejecutar archivos de `ARCHIVO/`, `supabase/seeds/` o `supabase/legacy/` sobre una base existente o productiva.

## 6. Mapa de migraciones por responsabilidad

### 6.1 Núcleo POS y estructura base

| Migración                                                   | Responsabilidad                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------- |
| `20260909193457_01_setup.sql`                               | Extensiones, tipos, identidad base y configuración inicial          |
| `20260909193545_02_to_06_pos_core.sql`                      | Tablas POS: carta, mesas, pedidos, líneas, cocina, pagos y caja     |
| `20260909193620_07_to_11_pos_pagos_finanzas_inventario.sql` | Pagos, finanzas, inventario y relaciones operativas                 |
| `20260909193920_12a_order_line_removals.sql`                | Registro de anulaciones de líneas                                   |
| `20260909194032_12_pos_identidad.sql`                       | Sesiones POS, autorización, checkout, caja y funciones de operación |
| `20260909194406_13_to_16_blindaje_vistas_admin_stats.sql`   | Vistas, blindajes administrativos y estadísticas                    |
| `20260909194859_17_to_19_offline_logs_hotfix.sql`           | Operación offline, logs y correcciones asociadas                    |

### 6.2 Seguridad e integridad multi-tenant

| Migración                                                            | Responsabilidad                                   |
| -------------------------------------------------------------------- | ------------------------------------------------- |
| `20260909195553_fix_isolation_loophole.sql`                          | Corrección de fuga de aislamiento                 |
| `20260909201808_security_hardening_phase1.sql`                       | Endurecimiento inicial de seguridad               |
| `20260909204631_security_hardening_phase2.sql.sql`                   | Endurecimiento adicional de políticas y funciones |
| `20260910050000_logs_scope_by_branch.sql`                            | Alcance de logs por sucursal                      |
| `20260910051000_tenant_granularity_reconciliation.sql`               | Reconciliación de granularidad tenant/sucursal    |
| `20260910052000_cash_payment_policy_isolation.sql`                   | Aislamiento de pagos y caja                       |
| `20260910053000_legacy_tenant_completion.sql`                        | Completar columnas y relaciones tenant heredadas  |
| `20260910054000_public_policy_and_logs_tenant.sql`                   | Políticas públicas y logs con tenant              |
| `20260910055000_view_permissions_cleanup.sql`                        | Limpieza de permisos de vistas                    |
| `20260910056000_global_policy_and_config_tenant.sql`                 | Políticas globales y configuración por tenant     |
| `20260910060000_financial_tenant_cash_session_guard.sql`             | Guardia financiera de sesiones de caja            |
| `20260910061000_staff_login_auto_tenant.sql`                         | Resolución automática de tenant en login          |
| `20260910062000_staff_login_prefer_selected_tenant.sql`              | Preferencia de sucursal seleccionada              |
| `20260910063000_dev_rpc_execute_hardening.sql`                       | Endurecimiento de RPC de desarrollo               |
| `20260910064000_preprod_cross_tenant_integrity.sql`                  | Triggers de integridad cruzada en preproducción   |
| `20260911202059_staff_login_strict_selected_tenant_105.sql`          | Login estricto por sucursal seleccionada          |
| `20260911203826_advisor_cleanup_rls_indexes_search_path.sql`         | RLS, índices y `search_path` de advisors          |
| `20260911204316_archive_redundant_exact_rls_policies.sql`            | Archivo de políticas RLS redundantes              |
| `20260911204751_consolidate_canonical_rls_policies_catalog_ops.sql`  | Consolidación de políticas RLS canónicas          |
| `20260911205547_fix_staff_login_expiration_column_qualification.sql` | Corrección de expiración de login                 |
| `20260911205857_scope_open_cash_session_unique_index_by_branch.sql`  | Unicidad de caja abierta por sucursal             |
| `20260911205942_scope_payment_session_guard_by_branch.sql`           | Guardia de pagos por sesión/sucursal              |

### 6.3 SaaS, demo y activación comercial

| Migración                                                           | Responsabilidad                                 |
| ------------------------------------------------------------------- | ----------------------------------------------- |
| `20260910022400_97_saas_marca_global.sql`                           | Marca global del SaaS                           |
| `20260910030000_98_marca_logo_secciones_letras.sql`                 | Logo, secciones y tipografías                   |
| `20260910040000_99_demo_request_foundation.sql`                     | Fundación de solicitudes demo                   |
| `20260910041000_100_mesas_crud_by_role.sql`                         | Mesas por rol                                   |
| `20260910042000_101_demo_compatibility.sql`                         | Compatibilidad de demo                          |
| `20260910043000_102_demo_manual_activation.sql`                     | Activación manual de demo                       |
| `20260910044000_103_development_team_access.sql`                    | Acceso del equipo de desarrollo                 |
| `20260910045000_104_demo_security_hardening.sql`                    | Endurecimiento de seguridad del formulario demo |
| `20260910057000_fix_demo_confirmation_returning.sql`                | Corrección de confirmación de demo              |
| `20260910058000_allow_admin_demo_provisioning.sql`                  | Provisionamiento demo por administrador         |
| `20260911211412_automate_demo_expiration_and_access_revocation.sql` | Expiración automática y revocación              |

### 6.4 Escalamiento horizontal y automatización

| Migración                                                       | Responsabilidad                                                            |
| --------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `20260911211350_scale_outbox_idempotency_and_branch_locks.sql`  | Outbox, idempotencia, claim con `SKIP LOCKED`, leases y locks por sucursal |
| `20260911211511_automate_reconciliation_and_outbox_cleanup.sql` | Reconciliación y limpieza del outbox                                       |
| `20260911211622_schedule_bjresto_automation_jobs.sql`           | Jobs de expiración y limpieza mediante `pg_cron`                           |
| `20260911211634_schedule_branch_reconciliation.sql`             | Job horario de reconciliación por sucursal                                 |
| `20260911190002_phase4_internal_worker_audit.sql`               | Auditoría mínima del worker en staging interno                             |

### 6.5 Idempotencia y precios server-side

| Migración                                                 | Responsabilidad                                                             |
| --------------------------------------------------------- | --------------------------------------------------------------------------- |
| `20260911190000_phase2_server_prices_and_idempotency.sql` | Claves por sucursal y trigger que resuelve nombre/precio desde `menu_items` |
| `20260911190001_phase3_server_order_line_seat.sql`        | RPC incremental de líneas con asiento y `client_key`                        |

## 7. Worker del outbox

Ruta local: `supabase/functions/bjresto-outbox-worker/`.

La Edge Function remota `bjresto-outbox-worker` está activa con `verify_jwt=true`, versión 2, en modo `internal_staging`. Reclama eventos con `pos_outbox_claim`, registra metadatos en `pos_outbox_worker_audit` y completa con `pos_outbox_complete`. Ante error usa `pos_outbox_fail`.

No se usa webhook externo en el modo actual. `OUTBOX_WEBHOOK_URL` sólo debe aparecer si se decide activar notificaciones externas en una fase posterior.

## 8. Reglas de precios

El cliente no es autoridad de precios. Para crear líneas se usa `pos_order_line_create` con pedido, producto, cantidad, modificadores, asiento y `client_key`. El precio y nombre se resuelven en PostgreSQL desde `menu_items`. No agregar argumentos de precio a RPCs críticas ni confiar en `unit_price` enviado desde navegador u offline.

## 9. Próximos trabajos

1. Ejecutar E2E protegido en staging con dos sesiones autenticadas.
2. Probar doble clic, red intermitente, reintentos, dos dispositivos y cambio de sucursal.
3. Hacer idempotente y auditable la activación manual desde `/equipo`.
4. Añadir observabilidad y dashboard operativo.
5. Revisar Supabase Auth: contraseñas filtradas, recuperación, MFA y roles.
6. Probar backup/restore y rollback; objetivos iniciales RPO 15 minutos y RTO 60 minutos.
7. Formalizar despliegue gradual y rollback por release.
8. Validar móviles, PWA, mala conectividad e impresión.
9. Activar webhook externo sólo si el negocio lo requiere.

## 10. Reglas de seguridad para el colaborador

No subir `.env`, `service_role`, tokens, PINs, contraseñas, datos de tarjetas o credenciales. No usar datos demo en producción. No borrar migraciones aplicadas. No ejecutar bootstrap, seeds o legacy como actualización. No cambiar la regla de activación comercial manual. La arquitectura objetivo usa servicios ligeros e independientemente desplegables; toda réplica, broker o proveedor nuevo requiere límites de dominio, ownership de datos, controles de seguridad, estrategia de fallos, observabilidad y ADR antes de habilitarlo.
