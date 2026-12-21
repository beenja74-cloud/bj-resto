# Migraciones históricas deprecadas

## Regla principal

Las migraciones ya aplicadas en Supabase **no se borran, renombran ni se mueven**. Supabase CLI usa el historial de migraciones para detectar divergencias; alterar sus nombres puede hacer que una base existente parezca desincronizada. Este archivo las marca como históricas y evita que se vuelvan a ejecutar manualmente.

La fuente canónica para las correcciones de permisos posteriores a esta reorganización es:

- `supabase/migrations/20260913000000_canonical_saas_security_baseline.sql`

## Familias que no deben reutilizarse

| Migración o familia                                                                                            | Motivo de deprecación                                                                                                            | Reemplazo                                                                              |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `20260909193545_02_to_06_pos_core.sql`                                                                         | Creó políticas POS amplias y grants directos que luego fueron restringidos por capas posteriores.                                | Migraciones canónicas actuales y baseline 20260913000000                               |
| `20260909193620_07_to_11_pos_pagos_finanzas_inventario.sql`                                                    | Creó `finance_settings` global y políticas permisivas; el código actual espera alcance por `sucursal_id`.                        | `20260912112000_finance_branch_scope_and_views.sql` más revisión de datos por sucursal |
| `20260909194032_12_pos_identidad.sql`                                                                          | Añadió políticas/grants genéricos de operación que chocaron con RLS por tenant.                                                  | Políticas consolidadas y baseline canónica                                             |
| `20260909195553_fix_isolation_loophole.sql`                                                                    | Parche de reparación de datos históricos; no debe reutilizarse como bootstrap multi-tenant.                                      | Migraciones de aislamiento actuales                                                    |
| `20260910041000_100_mesas_crud_by_role.sql`                                                                    | Mezcla CRUD de salón, roles y grants que fue reemplazada por contratos posteriores.                                              | Contrato de roles vigente + baseline                                                   |
| `20260912100000_platform_superadmin_tenant_owner_isolation.sql`                                                | Introdujo la separación correcta de superadmin/tenant, pero quedó seguida por múltiples restauraciones y revocaciones parciales. | Mantener su historia aplicada y usar baseline para la autorización POS                 |
| `20260912104500_revoke_anon_internal_definers.sql` y `20260912105000_revoke_public_internal_definers_v2.sql`   | Revocaron helpers internos requeridos por terminales POS anon con token, produciendo errores `permission denied`.                | Grants explícitos de la baseline; el acceso sigue cerrado por RPC/token                |
| `20260912153000_restore_public_branch_context.sql` a `20260912153400_restore_public_theme_context.sql`         | Restauraciones puntuales de contexto después de revocaciones; no deben copiarse a nuevos tenants.                                | Contexto de sucursal vigente y baseline                                                |
| `20260912160000_harden_platform_function_grants.sql` a `20260912162100_revoke_unused_anon_catalog_dml.sql`     | Secuencia de grants/revokes contradictorios para catálogo y caja.                                                                | `20260913000000_canonical_saas_security_baseline.sql`                                  |
| `20260912201000_inventory_suppliers_purchases_deliveries.sql` a `20260912201600_inventory_pos_crud_grants.sql` | Correcciones incrementales de inventario con permisos separados que deben conservarse sólo como historial.                       | Revisar el contrato de inventario antes de nuevas extensiones                          |

## Correcciones aplicadas en la baseline

La baseline vuelve a conceder `EXECUTE` únicamente a los helpers que el terminal POS necesita para funcionar con rol `anon`: `pos_session_staff_id`, `pos_can_manage_cash`, `pos_can_manage_catalog`, `pos_authed` y `pos_has_session`. Estos helpers no reemplazan la autorización: las RPC de POS siguen validando el token, la sucursal y el rol del empleado.

También reconoce explícitamente al superadmin SaaS en caja, catálogo, autenticación POS y sesión operativa. Esto evita que el dueño del SaaS quede bloqueado por depender sólo de `user_roles`, sin abrir el acceso a usuarios ordinarios.

## Procedimiento para una base existente

No ejecutar los archivos históricos de forma manual. Revisar `supabase migration list`, aplicar únicamente migraciones pendientes y, en staging, comprobar:

1. El dueño SaaS puede cambiar de sucursal y operar caja, catálogo, mesas y pagos.
2. El jefe sólo opera sus sucursales asignadas.
3. Un garzón no lee ni escribe la sucursal de otro restaurante.
4. Los terminales POS anon sólo funcionan con un token de turno válido.
5. `finance_settings` tiene `sucursal_id` y no se usa como singleton global en nuevas instalaciones.
6. La prueba de aislamiento devuelve cero datos cruzados.
