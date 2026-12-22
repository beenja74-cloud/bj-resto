# Informe de deuda histórica técnica — BJresto

**Fecha:** 25 de septiembre de 2026  
**Alcance:** auditoría y correcciones incrementales sobre la copia de trabajo importada desde `BJ-RESTO.zip`.  
**Estado:** **parcialmente resuelto; parches remotos de aislamiento, RLS, privilegios e índices aplicados. Sigue sin apto para go-live hasta completar staging, backup/restore y pruebas E2E externas.**

## 1. Resumen ejecutivo

Se ejecutó un baseline reproducible antes de modificar el código. La instalación congelada, TypeScript, lint, tests y build pasaron inicialmente con 151 tests. La auditoría identificó un riesgo de aislamiento de sucursal en el fallback de autorización de endpoints de servidor, dos riesgos de fail-open en cobros de terminales y una transición de estados de pago susceptible a webhooks duplicados o fuera de orden. También se detectó que el comando de preview dependía de un `wrangler` no declarado.

Se corrigieron esos riesgos sin editar migraciones existentes, sin ejecutar escrituras remotas y sin desactivar RLS. La validación final desde lockfile congelado pasó con **22 archivos de test y 156 tests**, typecheck, lint, build y escaneo de secretos. El preview real del artefacto Nitro arrancó con Wrangler fijado y respondió `200` en `/presentacion` y `/carta`. El endpoint `/api/health` respondió `503` porque el proceso de preview no recibió variables de runtime de Supabase; se clasifica como bloqueo externo de configuración.

Durante la revisión read-only del proyecto `RESTO-SAAS` se encontró que la función remota `pos_api_contexto` todavía permitía elegir una sucursal por `p_sucursal` sin comprobar la sucursal real del turno y tenía ejecución para `anon`. Con autorización explícita se aplicó el SQL de `20260925021500_harden_pos_api_context_branch_scope.sql` mediante Supabase MCP, con nombre remoto `harden_pos_context_branch_scope`. La verificación posterior confirmó `SECURITY DEFINER`, `search_path=public, extensions`, `anon_execute=false`, `authenticated_execute=true` y las comprobaciones de `staff_sessions.sucursal_id` y `staff.sucursal_id`.

En la siguiente auditoría de roles se detectaron grants `UPDATE/DELETE` directos del rol `anon` sobre tablas administrativas, aunque sus políticas RLS ya bloquearan la mayoría de accesos. Se aplicó `20260925023000_revoke_anon_admin_dml_grants.sql`, manteniendo las lecturas públicas necesarias de estilo, portada, restaurantes y sucursales. La verificación remota confirmó DML `false` para `anon` en las siete tablas y políticas `authenticated` intactas.

La auditoría del Advisor confirmó duplicados exactos de índices en 36 grupos, principalmente índices de columnas FK generados con prefijo `advisor_fk_`, además de dos índices únicos idénticos en `payment_intents`. Se aplicó `20260925023500_drop_exact_duplicate_indexes.sql` para eliminar sólo los índices no primarios y no vinculados a constraints. La verificación posterior devolvió cero grupos duplicados y confirmó la presencia de las claves primarias y de `payment_intents_provider_external_uidx`.

No se declara la deuda histórica saldada: quedan pruebas de staging, proveedores de pago, dispositivos, backups, observabilidad y rutas operativas completas.

## 2. Cambios implementados

| Prioridad | Área                        | Archivos                                                                            | Cambio                                                                                                                                                                                                                                       | Riesgo residual                                                                                                                      |
| --------- | --------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| P0/P1     | Aislamiento tenant/sucursal | `src/lib/tenant/withTenant.ts`                                                      | Eliminado el fallback a `pos_authorize`; si `pos_api_contexto` falla, la API responde `503` en lugar de resolver la sucursal desde una cabecera del navegador. Se exige coincidencia entre la sucursal solicitada y la resuelta por la base. | Requiere verificar la RPC canónica y políticas RLS en staging.                                                                       |
| P1        | Cobros                      | `src/routes/api/public/pos-terminal-charge.ts`                                      | Las consultas fallidas de terminales responden `503`; una terminal no asociada responde `403`; se añadió timeout de 10 segundos al proveedor.                                                                                                | Falta prueba con cuenta de proveedor y terminal de staging.                                                                          |
| P1        | Webhooks/pagos              | `src/routes/api/public/pos-terminal-webhook.ts`, `src/lib/payment-intent-status.ts` | Webhooks duplicados son idempotentes; estados terminales no retroceden ni cambian a otro terminal; la actualización condiciona el estado leído para reducir carreras.                                                                        | Firma y payload deben probarse contra el proveedor real; la semántica de estados debe confirmarse con negocio.                       |
| P1        | Tests                       | `src/lib/payment-intent-status.test.ts`, `src/lib/tenant/withTenant.test.ts`        | Se añadieron pruebas de transición monotónica, repetición de webhook, error de RPC, cierre fail-closed y sucursal discordante.                                                                                                               | No sustituyen pruebas negativas RLS/E2E en staging.                                                                                  |
| P1        | CI/preview                  | `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`                             | `wrangler@4.139.0` quedó fijado como dependencia de desarrollo y `pnpm preview` funciona en checkout limpio.                                                                                                                                 | Debe ejecutarse el workflow real en GitHub antes del merge.                                                                          |
| P0        | Supabase/RPC                | `supabase/migrations/20260925021500_harden_pos_api_context_branch_scope.sql`        | La RPC ahora liga token de turno, staff y sucursal; se revocó ejecución anónima.                                                                                                                                                             | Deben completarse pruebas negativas cross-branch y registrar la migración en el flujo operativo del proyecto.                        |
| P1        | Grants/roles                | `supabase/migrations/20260925023000_revoke_anon_admin_dml_grants.sql`               | Revocados `INSERT/UPDATE/DELETE` directos de `anon` en tablas administrativas; lecturas públicas legítimas conservadas.                                                                                                                      | Las pruebas de negocio de plataforma deben confirmar que las mutaciones siguen pasando por los flujos `authenticated`/RPC esperados. |
| P1        | Rendimiento/esquema         | `supabase/migrations/20260925023500_drop_exact_duplicate_indexes.sql`               | Eliminados duplicados exactos detectados por Advisor; se conservaron índices primarios, constraints e índices únicos canónicos.                                                                                                              | Conviene observar planes de consulta y tiempos de escritura después del despliegue.                                                  |
| P2/P3     | Documentación               | `ROADMAP-PRODUCCION.md`                                                             | Se registraron baseline, correcciones, métricas, evidencia y bloqueos externos.                                                                                                                                                              | Requiere mantenerlo actualizado con resultados de staging.                                                                           |

## 3. Seguridad

La frontera server-only se mantuvo activa: el test del guardián usa importación dinámica y no se relajó la regla ESLint que impide importar el cliente administrativo desde UI. El escaneo del bundle revisó **172 archivos públicos** y no detectó service role, claves secretas, cadenas de conexión, tokens de proveedor ni claves privadas.

La corrección principal de seguridad es fail-closed: una falla de la RPC que resuelve actor, tenant, permiso y sucursal ya no deriva a una autorización que desconoce la sucursal. La API de cobros valida que la terminal pertenezca al local resuelto y no continúa ante errores de consulta.

La auditoría remota read-only confirmó RLS habilitado en las tablas públicas operativas y RLS forzado en las tablas críticas de operación, incluidas `payment_intents`, `payment_terminals`, `payments`, `cash_sessions`, `orders`, `staff` y `staff_sessions`. También confirmó que el health de Auth responde `200` y que cinco tablas principales son legibles con la clave publicable suministrada. No se ejecutaron pruebas de escritura ni fixtures destructivos.

Después de la auditoría inicial sí se aplicaron parches remotos versionados mediante el conector Supabase: guardas de sesión/sucursal en autoservicio, consolidación RLS, revocación de helpers internos, ocultamiento GraphQL e índices duplicados. La evidencia de Password Protection, MFA, backups/restore, proveedor de pagos y pruebas negativas cross-tenant/cross-branch sigue **BLOQUEADA EXTERNAMENTE** hasta ejecutar las validaciones protegidas en staging.

## 4. Rendimiento y artefacto

El baseline generó `.output` de aproximadamente **11 MiB** y 163 archivos públicos de assets. El build final generó el artefacto Nitro en `.output`, **167 entradas precacheadas** y los archivos PWA bajo `.output/public`. Los nombres hashados se conservaron.

El preview de Wrangler confirmó navegación directa con `200` en `/presentacion` y `/carta`. `/api/health` devolvió `503` sin variables de runtime Supabase, resultado esperado para este checkout sin configuración externa. No se midieron latencias de Supabase, consultas por pantalla, canales Realtime, carga, dispositivos ni proveedor de pagos.

El build conserva avisos informativos de Vite sobre un import dinámico que también tiene import estático y deprecaciones de dependencias (`eslint@9.39.5`, `recharts@2.15.4` y subdependencias de Wrangler). No se actualizaron majors de forma masiva.

## 5. Pruebas ejecutadas

| Comando                                            | Resultado                                               |
| -------------------------------------------------- | ------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                   | OK                                                      |
| `pnpm check`                                       | OK                                                      |
| `pnpm lint`                                        | OK, sin errores ni warnings de ESLint                   |
| `pnpm test`                                        | OK, 25 archivos y 160 tests                             |
| `pnpm build`                                       | OK, `.output` generado y PWA con 167 entradas           |
| `pnpm security:scan-client`                        | OK, 172 archivos públicos sin secretos de servidor      |
| `pnpm preview --host 0.0.0.0 --port 8081`          | OK con Wrangler fijado                                  |
| `curl /presentacion`, `curl /carta` contra preview | HTTP 200                                                |
| `curl /api/health` contra preview                  | HTTP 503 por falta de runtime Supabase; bloqueo externo |

No se ejecutaron seeds, cobros ni pruebas destructivas remotas. Sí se ejecutaron migraciones DDL/grants no destructivas y verificaciones SQL en Supabase mediante el conector autorizado.

## 6. Estado de deuda

| Estado                 | Tarea                                                              | Evidencia                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Completado             | Baseline reproducible local                                        | Logs en `.baseline/`; instalación, check, lint, test y build iniciales OK.                                                                  |
| Completado             | Cierre fail-closed de autorización de API                          | Código y `withTenant.test.ts`; validación final OK.                                                                                         |
| Completado             | Validación estricta de terminal y timeout de proveedor             | Endpoint corregido; check/lint/build OK.                                                                                                    |
| Completado             | Transición monotónica e idempotente de webhooks                    | `payment-intent-status.test.ts`; tests OK.                                                                                                  |
| Completado             | Preview reproducible                                               | Wrangler fijado en package/lockfile; preview local OK.                                                                                      |
| Completado             | Scan de secretos del bundle                                        | 172 archivos revisados, cero hallazgos.                                                                                                     |
| Parcial                | Rutas críticas y refresh                                           | Sólo `/presentacion` y `/carta` probadas directamente en preview.                                                                           |
| Parcial                | CI reproducible                                                    | Configuración revisada localmente; falta ejecutar el workflow real en GitHub.                                                               |
| Completado             | Supabase health, definición y grants de `pos_api_contexto`         | Proyecto `nvbrgayfxauqbzwhynmb`: Auth health 200; RPC con branch checks y `anon_execute=false`; lectura read-only de tablas principales OK. |
| Completado             | Grants DML administrativos de `anon`                               | Siete tablas auditadas con `anon_insert/update/delete=false`; lecturas públicas de estilo, portada, restaurantes y sucursales preservadas.  |
| Completado             | Índices duplicados del Advisor                                     | Cero grupos con definición idéntica después de la migración; claves primarias y el índice único canónico de pagos preservados.              |
| Bloqueado externamente | Pruebas negativas RLS y E2E de aislamiento con fixtures            | Requiere cuentas de mínimo privilegio y dos sucursales/tenants controlados.                                                                 |
| Bloqueado externamente | E2E de caja, pagos, inventario, offline y roles                    | Requiere fixtures y cuentas de mínimo privilegio en staging.                                                                                |
| Bloqueado externamente | Webhook real, replay, firma y proveedor de terminal                | Requiere sandbox del proveedor.                                                                                                             |
| Bloqueado externamente | Backups/restore, MFA, Password Protection y rotación de secretos   | Requiere panel y proyecto de staging/producción.                                                                                            |
| Pendiente              | Reducción de chunks grandes y migración de dependencias deprecated | Requiere medición de uso real y plan de compatibilidad.                                                                                     |

## 7. Riesgos restantes

El riesgo principal antes de producción es operativo y externo: la corrección local no demuestra que la base remota tenga aplicada la RPC `pos_api_contexto`, sus políticas RLS ni los grants correctos. Promover sin esa evidencia podría convertir el cierre fail-closed en indisponibilidad, aunque no en cruce de sucursales.

También faltan pruebas de concurrencia de pagos en el proveedor real, configuración de secretos en el runtime, observabilidad y rollback. La respuesta `503` de health en el preview local debe resolverse inyectando las variables correctas en staging; no debe ocultarse cambiando el endpoint para devolver éxito sin conectividad.

## 8. Siguiente paso

1. Crear o seleccionar un proyecto de staging separado y confirmar que el commit y las migraciones canónicas coinciden.
2. Configurar variables de runtime de staging sin almacenarlas en el repositorio y comprobar `/api/health`.
3. Ejecutar `node scripts/qa-rls-deny-concurrency.mjs` con variables de staging y guardar evidencia read-only.
4. Ejecutar E2E con dos tenants, dos sucursales y roles de mínimo privilegio, incluyendo reintentos y carreras de webhook.
5. Ejecutar el workflow CI real en GitHub y conservar el artefacto `.output`.
6. Configurar backups, restore probado, Password Protection, MFA, rate limiting y observabilidad.
7. Revisar el checklist go/no-go y sólo después abrir una ventana de despliegue con rollback identificable.

## 9. Entregables

Los cambios de código y documentación quedan en la copia de trabajo indicada en la entrega. El roadmap operativo actualizado está en `ROADMAP-PRODUCCION.md`; este informe contiene la matriz final y los límites de evidencia.

## 10. Actualización remota posterior — 25-09-2026 19:00

Se revisaron los fotogramas del panel de Supabase y se aplicaron parches no destructivos mediante el conector autorizado sobre `nvbrgayfxauqbzwhynmb`.

| Área                               | Estado actual          | Evidencia                                                                                                                                         |
| ---------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guardas de autoservicio            | Completado             | Los RPC críticos exigen sesión/permisos y filtran por sucursal.                                                                                   |
| Políticas RLS permisivas múltiples | Completado             | `rls_multiple_groups = 0`.                                                                                                                        |
| Helpers internos expuestos         | Parcialmente corregido | Revocados `EXECUTE` en `pos_actor_sucursal()`, `pos_authorize(text,text)` y `pos_carta_theme_actual()` para `PUBLIC`, `anon` y `authenticated`.   |
| Índices duplicados exactos         | Completado             | `duplicate_groups = 0`; se conservaron PK/UNIQUE canónicos.                                                                                       |
| Índices estadísticamente no usados | Pendiente controlado   | No se eliminaron sin análisis de planes/carga; no es seguro tratarlos como deuda automática.                                                      |
| GraphQL                            | Parcial                | Se marcaron objetos internos con `@graphql({"omit": true})`; el advisor aún reporta grants REST, que no se revocan sin pruebas de compatibilidad. |
| Validación local                   | Pendiente              | Este checkout no tiene `node_modules`; ejecutar CI/staging con instalación congelada.                                                             |

Migraciones remotas de esta fase: `autoservicio_rpc_tenant_session_guards`, `consolidate_pos_core_permissive_rls`, `consolidate_remaining_permissive_rls`, `omit_internal_objects_from_pg_graphql`, `revoke_unused_pos_helper_execute`, `drop_exact_duplicate_indexes_and_internal_theme_helper` y `finish_duplicate_index_and_theme_helper_revoke`.


## 11. Actualización — motores de escalamiento (22-12-2026)

Rama `feat/motores-escalamiento-20261222` (sin commit al momento de este informe). **Avance global de código del plan de escalamiento: ~45 %** (detalle por fase en `docs/PLAN-ESCALAMIENTO-MODULAR.md`). Esta sección salda la deuda **local** de la refactorización; no declara saldada la deuda externa de staging, que sigue bloqueada.

| Deuda local | Estado | Evidencia |
| --- | --- | --- |
| Tres lockfiles en conflicto (`bun.lock`, `package-lock.json`, `pnpm-lock.yaml` desincronizado) | **Saldada** | `pnpm-lock.yaml` regenerado y sincronizado con `package.json`; eliminados `bun.lock`, `package-lock.json` y `bunfig.toml`; gestor único fijado en `packageManager: pnpm@11.25.0`; CI migrado a Corepack + `pnpm install --frozen-lockfile` (`.github/workflows/ci.yml`); guías `CONTEXTO-AGENTES.md`, `README.md`, `ONBOARDING-DESARROLLADOR.md` y `docs/PRODUCCION-OPERACION.md` alineadas a pnpm. `pnpm install --frozen-lockfile` verificado en local. |
| Contratos POS sin validación runtime | **Saldada** | `src/contracts/pos.ts` y `src/contracts/offline.ts` (Zod, firmas RPC reales de migraciones) con tests en `src/contracts/offline.test.ts`. |
| Fronteras entre motores sin enforcement | **Parcial** | Reglas ESLint `no-restricted-imports` en `eslint.config.js` para `domain`/`application` y para garzonaje; scripts `pnpm verify:boundaries` y `pnpm test:engines`. Falta endurecer fronteras de UI entre motores. |
| Persistencia offline que emitía antes de guardar | **Saldada** | Cola real (`src/lib/offline-queue.ts`) con `await persistOps` antes de emitir en enqueue/discard/retry/drenaje; callers async en slices de cocina/pedidos/pagos y `OfflineBar`; coordinador genérico en `src/platform/offline/coordinator.ts` con tests de persist-before-reflect, lease, scope A→B y migración v3→v4. El lease entre pestañas queda documentado como no atómico: la garantía fuerte es la idempotencia del servidor. |
| Paneles SaaS y gráficos en el bundle inicial | **Parcial** | Lazy por pestaña en `equipo.tsx` con todos los `Suspense` presentes (incluidos `Tarjeta` y `EquipoYAccesos`) y lazy de Resumen/Ventas en `finanzas.tsx`. Build 22-12-2026: ruta `equipo` ~68 kB (antes ~287 kB); PieChart/BarChart, jsPDF (~635 kB) y html2canvas (~318 kB) siguen grandes y quedan como deuda P2 explícita. |
| Servicios de pedidos/cocina/carta inexistentes | **Parcial** | `pedido-service.ts`, `cocina-service.ts` y `carta-service.ts` registrados en `createServices` con tests de aislamiento tenant/sucursal y fail-closed (`motores-services.test.ts`). Falta migrar los flujos de UI completos. |
| Piloto de estado por motor | **Parcial** | `src/modules/garzonaje/store.ts` (selector Zustand real + factory por scope) y `MesasAdmin` migrado. Quedan ~26 consumidores de `usePos` por migrar. |

Validación local de esta entrega: `pnpm check` OK; `pnpm test` 328 tests Vitest (58 archivos) + 6 tests Node OK; lint de archivos modificados OK; verificadores `test:scale`, `test:outbox-worker`, `test:phase3` y `security:verify` OK; `pnpm build` OK (PWA 236 entradas precacheadas).

**Sigue bloqueado externamente (no saldado):** ejecución real del workflow de CI en GitHub, staging con pruebas negativas RLS/E2E de dos tenants/sucursales, pagos/webhooks reales con proveedor, backups/restore probado, MFA/Password Protection y observabilidad. Sin esa evidencia no se declara apto para go-live.
