# Scripts del proyecto

## Scripts activos

Los scripts activos deben ser reproducibles, idempotentes cuando escriban datos y estar referenciados desde `package.json`, el roadmap o la documentación de QA.

| Script                               | Propósito                                                                                                |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `verify-supabase-layout.mjs`         | Verifica que sólo las migraciones canónicas sean ejecutables.                                            |
| `verify-qa-regressions.mjs`          | Regresiones QA conocidas.                                                                                |
| `verify-phase3-contract.mjs`         | Contrato de líneas server-side e idempotencia.                                                           |
| `verify-scale-contract.mjs`          | Contrato de escalabilidad y aislamiento.                                                                 |
| `verify-outbox-worker.mjs`           | Contrato del worker outbox.                                                                              |
| `verify-role-semantics.mjs`          | Impide mezclar superadmin de plataforma con admin de tenant.                                             |
| `verify-security-contract.mjs`       | Verifica migraciones de seguridad y que todo E2E remoto tenga un guard de staging.                       |
| `test-multi-restaurant-flow.mjs`     | Flujo multi-restaurante.                                                                                 |
| `qa-staging-target.mjs`              | Bloquea destinos no confirmados, URLs HTTP y discrepancias entre URL y ref de staging.                   |
| `daily-saas-monitor.mjs`             | Monitor operativo; requiere una decisión explícita de scheduler y credenciales fuera del repositorio.    |
| `e2e-ruka-provision-and-finance.mjs` | E2E financiero reproducible de El Ruka; exige tres RUTs QA desde el entorno seguro.                      |
| `e2e-garzon-flow-current.mjs`        | Jornada E2E de garzón y encargado; exige `QA_GARZON_RUT` y `QA_ENCARGADO_RUT` desde el entorno seguro.   |
| `verify-qa-pins.mjs`                 | Verifica PIN y rol QA; exige `QA_JEFE_RUT`, `QA_GARZON_1_RUT` y `QA_GARZON_2_RUT` fuera del repositorio. |
| `cleanup-ruka-qa-open-orders.mjs`    | Limpieza controlada de pedidos QA de El Ruka; exige RUT/PIN QA del entorno seguro.                       |
| `e2e-trial-reversible.mjs`           | E2E reversible de solicitud de trial sin activar credenciales.                                           |
| `e2e-security-alerts.mjs`            | Rechazo controlado de PIN de fixture y verificación de alerta; exige `TEST_STAFF_RUT`.                   |
| `e2e-branch-chief-security.mjs`      | Smoke de lectura POS por encargado; exige `TEST_STAFF_RUT`.                                              |
| `e2e-inventory-suppliers.mjs`        | E2E reversible de inventario/proveedor; exige `TEST_STAFF_RUT`.                                          |
| `qa-session-cache-rls-stress.mjs`    | Estrés de lecturas/RLS con sesión QA; exige `TEST_STAFF_RUT`.                                            |
| `cleanup-inventory-suppliers-qa.mjs` | Limpia fixtures del proveedor QA; exige `TEST_STAFF_RUT`.                                                |

**Regla de ejecución remota:** todos los E2E/QA/seeds/limpiadores remotos bajo `scripts/` exigen `TEST_SUPABASE_URL` más `TEST_STAGING_PROJECT_REF`; una guarda valida su coincidencia exacta y bloquea el único proyecto accesible no confirmado. Además, sólo los E2E POS exigen `TEST_STAFF_RUT`. Usa fixtures sintéticas dedicadas y secretos del gestor seguro. Definir `TEST_SUPABASE_*` por sí solo no autoriza un ambiente como staging.

## Material archivado

`archive/20260912-one-off-qa/` contiene diagnósticos, pruebas remotas y utilidades puntuales que no forman parte del contrato automatizado. Se conservan sólo para auditoría histórica. No deben entrar en CI ni ejecutarse contra producción sin revisión, variables explícitas y un plan de limpieza.

Los E2E históricos que no aparecen en `package.json`/en este catálogo y aún invocan el contrato POS anterior por PIN no se consideran listos para ejecutar: deben migrarse a `staff_login(p_rut, p_pin, p_sucursal_slug)` y recibir RUTs QA desde el entorno seguro antes de rehabilitarse.

## Ingreso POS de personal

El login vigente es `staff_login(p_rut, p_pin, p_sucursal_slug)`: el RUT localiza los locales activos, pero sólo la coincidencia de RUT, PIN válido y sucursal emite una sesión. No se almacena RUT en claro. Antes de aplicar la migración en staging, los perfiles QA existentes deben recibir RUT de prueba por el panel de equipo; no reutilices RUT reales en fixtures. Los smoke scripts aceptan los RUTs sólo mediante variables de entorno/secret manager y nunca deben imprimirlos.

## Regla de retiro

Un script archivado puede eliminarse después de que exista evidencia de que ningún documento, pipeline, scheduler o procedimiento operativo lo necesita. Antes de borrarlo se debe actualizar el índice de auditoría y conservar el resultado relevante, no el ejecutable.
