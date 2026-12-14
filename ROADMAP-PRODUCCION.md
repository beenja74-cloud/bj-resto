# Roadmap de BJresto hacia producción

**Fecha de auditoría:** 25 de septiembre de 2026  
**Última actualización:** 25 de septiembre de 2026, 21:28 (Chile)  
**Alcance:** importación del proyecto `BJ-RESTO.zip`, revisión de arquitectura, build, activos, calidad estática, controles remotos de sólo lectura y cambio de ingreso POS mediante RUT+PIN.

> **Estado de salida: NO-GO para producción.** El código y la migración se prepararon y validaron localmente; no se aplicó la migración de RUT ni se hicieron escrituras E2E en Supabase. El proyecto remoto accesible no quedó confirmado como staging aislado, faltan fixtures autorizadas con RUT ficticio y faltan pruebas reales de aislamiento, POS/pagos y rollback. Esta entrega queda **lista para revisión y despliegue controlado a staging**, no certificada como lista para go-live.

### Snapshot de la entrega RUT → local → PIN

- **Implementado localmente:** RUT chileno validado por dígito verificador; localización automática si hay una sola sucursal y selección si hay varias; PIN obligatorio antes de abrir sesión; alta/asignación de RUT desde administración.
- **Privacidad/seguridad:** Supabase Vault + HMAC-SHA-256; la lista administrativa sólo devuelve `rut_configurado`; tablas de índice e intentos tienen REVOKE y RLS deny-all para clientes; rate limit por dispositivo/IP y purga de eventos pasados 30 días.
- **QA remoto:** todos los scripts E2E/QA/seed/cleanup remotos verifican `TEST_STAGING_PROJECT_REF` contra la URL HTTPS exacta y bloquean el proyecto remoto no confirmado; 6 tests cubren ese guard.
- **Datos existentes:** garzones/encargados existentes deben recibir RUT de fixture antes de usar el nuevo login; no se infiere ni se migra RUT real. El usuario DevTeam y sus credenciales no se modificaron.
- **Pendiente remoto:** aplicar `supabase/migrations/20260926000500_staff_rut_branch_login.sql` primero en un proyecto de staging confirmado; comprobar Vault, grants/RLS y login; ejecutar E2E con RUTs ficticios guardados fuera del repositorio. La auditoría sólo-lectura halló el único proyecto accesible `RESTO-SAAS` sin branches.
- **Correcciones de cierre local:** versión de migración posterior al historial remoto; retorno estructurado conserva auditoría de intentos fallidos; guard de PIN duplicado y grants `service_role` preservados; scripts E2E empaquetados actualizados a RUT QA.
- **Límites de pruebas:** la simulación multi-local y los validadores locales no prueban el comportamiento real de PostgreSQL/Supabase, dispositivos, caja o proveedor de pagos.

## 0. Auditoría de deuda histórica — ejecución local

**Estado:** parcial, con correcciones críticas locales y remotas aplicadas. Esta sección registra la ejecución realizada el 25 de septiembre de 2026; no sustituye las pruebas de staging ni una revisión de go-live.

| Prioridad | Hallazgo                                                                                                                                                | Corrección                                                                                                                                                                                                 | Evidencia                                                                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0/P1     | El fallback de `withTenant` podía usar `pos_authorize` y luego resolver la sucursal desde `x-pos-sucursal`, que es un dato controlado por el navegador. | Se eliminó el fallback. Si `pos_api_contexto` falla, la ruta responde `503`; el contexto válido debe devolver actor, tenant, permiso y sucursal.                                                           | `VERIFICADO LOCALMENTE`: `src/lib/tenant/withTenant.test.ts` cubre fallo cerrado y sucursal discordante.                                                                                 |
| P1        | La API de terminal podía continuar si fallaba la consulta de terminales o si no había una terminal asociada al local.                                   | La validación ahora falla cerrada (`503` ante error de consulta y `403` ante terminal no perteneciente) y el proveedor tiene timeout de 10 segundos.                                                       | `VERIFICADO LOCALMENTE`: typecheck, lint y build aprobados. La prueba contra proveedor real queda para staging.                                                                          |
| P1        | Webhooks duplicados o fuera de orden podían retroceder una intención ya resuelta.                                                                       | Se añadió una regla de transición monotónica, repetición idempotente del mismo estado y condición de actualización por estado leído.                                                                       | `VERIFICADO LOCALMENTE`: `src/lib/payment-intent-status.test.ts`.                                                                                                                        |
| P1        | `pnpm preview` dependía de un `wrangler` no declarado y fallaba en checkout limpio.                                                                     | Se fijó `wrangler@4.139.0` como dependencia de desarrollo y el lockfile quedó actualizado.                                                                                                                 | `VERIFICADO LOCALMENTE`: preview arranca con Wrangler y responde 200 en `/presentacion` y `/carta`.                                                                                      |
| P0        | La RPC remota `pos_api_contexto` validaba el token, pero no comparaba la sucursal del turno con `p_sucursal`; además tenía ejecución para `anon`.       | Se aplicó el SQL de `20260925021500_harden_pos_api_context_branch_scope.sql` vía Supabase MCP con nombre `harden_pos_context_branch_scope`; liga `staff_sessions` y `staff` a la sucursal y revoca `anon`. | `VERIFICADO CONTRA SUPABASE READ-ONLY`: `security_definer=true`, `search_path=public, extensions`, `anon_execute=false`, `authenticated_execute=true`, checks de sesión/staff presentes. |
| P1        | `anon` conservaba grants `UPDATE/DELETE` directos sobre tablas administrativas, aunque RLS bloqueara las rutas no autorizadas.                          | Se aplicó `20260925023000_revoke_anon_admin_dml_grants.sql`, revocando DML anónimo en correos administrativos, estilo, portada, restaurantes, sucursales y cuarentena.                                     | `VERIFICADO CONTRA SUPABASE READ-ONLY`: todos esos grants quedaron `false`; las lecturas públicas de estilo, portada, restaurantes y sucursales permanecen.                              |
| P1        | El Advisor reportaba índices duplicados exactos, incluyendo pares de índices FK y dos índices únicos idénticos en `payment_intents`.                    | Se aplicó `20260925023500_drop_exact_duplicate_indexes.sql`; se eliminaron únicamente los duplicados no primarios/no vinculados a constraints, conservando los índices canónicos.                          | `VERIFICADO CONTRA SUPABASE READ-ONLY`: cero grupos con definición idéntica; `payment_intents_provider_external_uidx` y claves primarias siguen presentes.                               |

### Baseline y validación posterior

El baseline más reciente pasó instalación congelada, TypeScript, lint, **171 tests Vitest (27 archivos) + 6 tests Node del guard** y build. También pasaron el verificador de layout (111 migraciones canónicas), contratos estáticos de seguridad, escenario sintético multi-local RUT+PIN, chequeos de sintaxis de scripts E2E y parser PostgreSQL para las 52 sentencias de la migración. El build produce `.output` de 11 MiB. Estas verificaciones no ejecutan los cuerpos PL/pgSQL ni sustituyen la migración/pruebas reales en staging. Vitest conserva un aviso informativo sobre `vite-tsconfig-paths`.

El preview real del artefacto se comprobó con Wrangler: `/presentacion` y `/carta` respondieron `200`. `/api/health` respondió `503` porque este checkout no recibió variables de runtime de Supabase; se clasifica como **BLOQUEADO EXTERNAMENTE**, no como éxito de conectividad.

### Riesgo restante inmediato

Siguen bloqueadas externamente las pruebas negativas RLS cross-tenant/cross-branch, E2E de caja y pagos, rotación de secretos, backups/restore, Password Protection/MFA, webhooks contra proveedor real, navegación completa de todas las rutas y pruebas en dispositivos reales. Ya se aplicaron migraciones remotas no destructivas de aislamiento, RLS, privilegios, GraphQL e índices; no se ejecutaron cobros, seeds ni operaciones destructivas.

## 1. Resumen ejecutivo

BJresto es una aplicación React con TanStack Start/Router, SSR y Nitro orientada a Cloudflare, con Supabase como backend de datos, autenticación, RPC, RLS y almacenamiento. El proyecto contiene una separación lógica entre interfaz y servidor: las rutas de pantalla viven en `src/routes`, las rutas API viven en `src/routes/api` y el wrapper SSR está en `src/server.ts`. Sin embargo, **todavía no existe una separación física de despliegues** entre frontend y backend: ambos se empaquetan dentro del mismo artefacto Nitro.

El build funcional pasa y, para el hosting tradicional acordado, los assets públicos se generan con nombres estables y legibles dentro de `.output/public/assets`. La invalidación se gestiona por deploy versionado, cabeceras y purga de CDN; las referencias siguen siendo generadas por Vite/TanStack Start y no se escriben manualmente.

Durante la auditoría se corrigieron las incoherencias detectadas: `vite-plugin-pwa` generaba `sw.js` en `dist`, aunque el frontend real de TanStack Start/Nitro se publica en `.output/public`; además, el lint tenía errores de formato y warnings de hooks/Fast Refresh. La configuración PWA ahora apunta a `.output/public`, ESLint queda limpio y la integración Supabase fue probada contra el proyecto conectado en modo sólo lectura. También se añadió un escaneo obligatorio del bundle cliente y se extrajo el formulario de alta de clientes a un componente reutilizable.

## 2. Estado verificado

| Área                     | Estado       | Evidencia                                                                                          |
| ------------------------ | ------------ | -------------------------------------------------------------------------------------------------- |
| Instalación reproducible | OK           | Baseline final: `pnpm install --frozen-lockfile`                                                   |
| TypeScript               | OK           | Baseline final: `pnpm check` sin errores                                                           |
| Tests unitarios          | OK           | Baseline final: 27 archivos, 171 Vitest + 6 tests Node del guard aprobados                         |
| Build producción         | OK local     | Baseline final: `pnpm build`, `.output` de 11 MiB; no se desplegó                                  |
| Assets estables          | OK           | `.output/public/assets/*.js/*.css` sin sufijos hash; invalidación por deploy/headers               |
| Assets públicos          | OK           | favicon, icon, manifest, robots, sitemap y marketing copiados a `.output/public`                   |
| Cache de assets          | OK           | `.output/public/_headers` conserva la política de cache del hosting y el deploy versionado         |
| PWA                      | Corregido    | Service worker alineado a `.output/public`                                                         |
| Lint                     | OK           | `pnpm lint` sin errores ni warnings en la última pasada                                            |
| Supabase / esquema       | Sólo lectura | Un proyecto accesible mediante conector; no está confirmado como staging ni recibió esta migración |
| Tests E2E contra staging | Pendiente    | Hay scripts operativos, pero requieren entorno, credenciales y fixtures controlados                |

## 3. Arquitectura actual y separación recomendada

### 3.1 Situación actual

- **Frontend:** React + TanStack Router/Start en `src/routes`, `src/components`, `src/hooks` y `src/store`.
- **Backend/SSR:** rutas server-side y API bajo `src/routes/api`, más el wrapper de errores en `src/server.ts`.
- **Datos y seguridad:** Supabase, RPC, RLS, sesiones e idempotencia.
- **Build/runtime:** Vite produce el cliente; TanStack Start/Nitro produce el servidor y el directorio público final `.output/public`.
- **Despliegue esperado:** Cloudflare/Nitro según `.output/server/wrangler.json` y `.output/nitro.json`.

### 3.2 Estructura objetivo

Mantener un monorepo, pero hacer explícita la frontera entre capas para reducir errores de importación y facilitar un futuro despliegue separado:

```text
apps/
  web/                 # UI, rutas visuales, componentes y estado de cliente
  api/                 # endpoints, validación, auth server-side y jobs
packages/
  contracts/           # schemas Zod, tipos DTO y errores públicos
  domain/              # reglas de negocio puras, sin imports de React/Supabase
  config/              # configuración compartida no secreta
supabase/
  migrations/
  functions/
```

Como paso intermedio de bajo riesgo, no mover todo de una vez. Primero prohibir imports desde `src/routes/api` hacia componentes de UI, centralizar contratos en `src/contracts` y centralizar acceso a Supabase en `src/server`. Después se puede extraer `apps/api` sin cambiar los contratos del frontend.

### 3.3 Contrato de comunicación

El frontend debe comunicarse con el backend exclusivamente mediante una capa `src/lib/api-client` basada en `fetch` tipado o un cliente generado desde contratos. No se deben importar helpers server-only, claves secretas, clientes administrativos de Supabase ni módulos Node desde componentes React. Las variables públicas deben comenzar con `VITE_`; las credenciales de servidor nunca deben llegar al bundle.

## 4. Plan por fases

### Fase 0 — Baseline reproducible y CI (1–2 días)

1. Fijar Node, Bun y `bun.lock` en CI.
2. Ejecutar en cada pull request: `bun install --frozen-lockfile`, `npm run check`, `npm run test` y `npm run build`.
3. Mantener ESLint obligatorio sobre archivos modificados y tratar la deuda global de formato en una limpieza separada.
4. Publicar como artefacto de CI únicamente `.output`; excluir `node_modules`, `.wrangler`, `.nitro`, `dist` y logs.
5. Añadir una comprobación que falle si aparecen claves de Supabase, `.env`, tokens o credenciales en el bundle cliente.

**Estado:** validado localmente. Se añadió `.github/workflows/ci.yml` con instalación reproducible, typecheck, lint, tests, build, escaneo del bundle y smoke check Supabase condicional por secrets. El pipeline queda listo para ejecutarse como gate de merge en GitHub.

**Criterio de salida:** build reproducible desde un checkout limpio y pipeline verde.

### Fase 1 — Limpieza y frontera front/backend (3–5 días)

1. Separar físicamente módulos `client-only` y `server-only` mediante carpetas y aliases.
2. Crear contratos Zod/TypeScript para endpoints públicos, POS, auth, cobros, inventario y sincronización offline.
3. Aplicar una regla ESLint que impida importar `server-only` desde UI.
4. Centralizar errores HTTP, logging sanitizado, timeouts, reintentos e idempotency keys.
5. Revisar que todas las rutas API validen tenant, sucursal, rol y sesión en servidor; nunca confiar en datos enviados por el navegador.
6. Documentar qué endpoints son públicos, autenticados, internos o de webhook.

**Estado:** ESLint impide importar `server-only` y el cliente Supabase server-only desde UI; se añadió `src/contracts/api.ts` con validación Zod para cobros y límites de payload. La separación física completa de carpetas y la matriz exhaustiva de autorización quedan como trabajo de migración posterior.

**Criterio de salida:** ningún secreto ni dependencia server-only aparece en los chunks del cliente y cada endpoint tiene contrato y política de autorización documentados.

### Fase 2 — Assets, rutas y caché (1–2 días)

1. Mantener assets compilados hashados en `.output/public/assets` para cache busting.
2. Mantener en `public/` sólo archivos pequeños y estables: favicon, manifest, robots, sitemap e iconos.
3. Usar imports Vite para assets versionados o URLs de Supabase Storage para imágenes de negocio; no concatenar rutas relativas manualmente.
4. Validar después del build que todas las referencias `/assets/...` presentes en HTML/manifest/service worker existan físicamente.
5. Mantener `Cache-Control: immutable` sólo para assets hashados; usar `no-cache` o TTL corto para HTML, `sw.js`, manifest y configuración mutable.
6. Verificar que `start_url`, `scope`, `navigateFallback` y las rutas públicas coincidan con el dominio final y con el router SSR.
7. Ejecutar una prueba de navegación directa en cada ruta crítica y una recarga offline del POS.

**Estado:** validado en build local: 167 entradas precacheadas, 161 assets hashados y referencias del service worker presentes físicamente. El comando `preview` sirve ahora el artefacto Nitro/Cloudflare mediante Wrangler bajo demanda, y `pnpm-workspace.yaml` declara explícitamente los scripts nativos permitidos. La ruta `/presentacion` respondió HTTP 200 en la vista previa local. Falta la prueba offline en dispositivos reales.

**Criterio de salida:** cero 404 de assets en una ejecución limpia; el service worker y el precache se generan dentro del mismo directorio público que se despliega.

### Fase 3 — Datos, seguridad y operación (1–2 semanas)

1. Promover migraciones Supabase versionadas y ejecutarlas sólo por pipeline.
2. Revisar RLS con pruebas negativas por tenant, sucursal, rol y sesión expirada.
3. Rotar secretos antes de producción y configurar variables separadas para staging/producción.
4. Configurar backups, retención, restore probado y procedimiento de rollback.
5. Añadir rate limiting, protección de webhooks, validación de firmas y límites de payload.
6. Sanitizar logs: nunca registrar PIN, tokens, cookies, correos completos ni payloads sensibles.
7. Instrumentar errores SSR/API, métricas de latencia, tasa de errores, colas offline, reintentos e impresiones.
8. Definir health checks: aplicación, Supabase, almacenamiento y servicios externos.

**Corrección aplicada:** los endpoints de terminal validan ahora el body con Zod, limitan payloads, mantienen firma HMAC constante y exponen `/api/health` sin información sensible. Las migraciones, backups/restore, pruebas E2E reales y rotación de secretos requieren acceso al pipeline y al proyecto de staging; no se pueden marcar como ejecutadas desde este checkout.

**Criterio de salida:** una restauración de base de datos y un rollback de aplicación están probados en staging y documentados.

### Fase 4 — QA de negocio y piloto (1 semana)

1. Ejecutar todos los tests unitarios y contratos existentes.
2. Ejecutar E2E en staging con datos sintéticos: onboarding, sucursales, roles, carta, mesas, pedido, cocina, caja, cierre, inventario, facturación, offline/outbox y reintentos.
3. Probar aislamiento cross-branch y cross-tenant con usuarios no privilegiados.
4. Validar impresoras, terminales, QR, PWA, móvil, tablet y reconexión de red.
5. Hacer pruebas de carga sobre consultas de caja, carta, inventario y reportes financieros.
6. Liberar a un restaurante piloto con feature flags y soporte operativo.

**Criterio de salida:** cero defectos críticos o de seguridad abiertos y métricas del piloto dentro de los umbrales acordados.

### Fase 5 — Go-live y operación continua

1. Congelar migraciones y cambios de alto riesgo durante la ventana de salida.
2. Ejecutar checklist de variables, dominio, certificados, webhooks, backups, observabilidad y usuarios iniciales.
3. Desplegar con versión identificable y rollback de un comando.
4. Vigilar errores, latencias, errores de RLS, colas offline y pagos durante las primeras 24–72 horas.
5. Revisar semanalmente dependencias, vulnerabilidades, backups restaurables y capacidad.
6. Mantener un registro de incidentes, decisiones de arquitectura y cambios de esquema.

## 5. Corrección aplicada en esta auditoría

En `vite.config.ts` se añadió:

```ts
outDir: ".output/public",
```

dentro de `VitePWA(...)`. Esto corrige la desalineación observada entre el destino predeterminado del plugin (`dist`) y el destino real del frontend generado por Nitro (`.output/public`). Los nombres hashados de JS/CSS se conservan deliberadamente y las referencias siguen siendo generadas por el bundler.

También se corrigieron los errores de calidad estática en los archivos afectados por Prettier, se declararon las dependencias faltantes de `useMemo`/`useEffect` y se documentaron en ESLint los exports utilitarios que conviven intencionalmente con componentes para no romper Fast Refresh. La validación final quedó en:

```text
pnpm lint   -> OK, 0 errores, 0 warnings
pnpm check  -> OK
pnpm test   -> OK, 19 archivos y 148 tests
pnpm build  -> OK, 165 entradas PWA precacheadas
Supabase    -> OK, auth health 200 y 5 tablas legibles en modo lectura
```

La API de Supabase está conectada al proyecto y el cliente usado por la aplicación (`@supabase/supabase-js`) pudo leer el esquema con `SUPABASE_URL` y `SUPABASE_KEY` sin realizar inserciones, actualizaciones ni eliminaciones.

## 6. Deuda técnica priorizada

| Prioridad | Tema                | Acción                                                                                      |
| --------- | ------------------- | ------------------------------------------------------------------------------------------- |
| P0        | CI                  | Ejecutar el primer pipeline y añadir el escaneo de secretos como gate de merge              |
| P0        | Seguridad           | Confirmar RLS, secretos, webhooks y límites antes de datos reales                           |
| P1        | Frontera de módulos | Separar `client-only`/`server-only` y contratos compartidos                                 |
| P1        | E2E staging         | Automatizar smoke tests con fixtures efímeros y limpieza garantizada                        |
| P1        | Observabilidad      | Errores SSR/API, health checks, métricas y alertas                                          |
| P2        | Rendimiento         | Revisar chunks grandes (`jspdf`, `recharts`, `html2canvas`) y carga diferida por ruta       |
| P2        | PWA                 | Probar actualización de SW, rollback de caché y recuperación offline en dispositivos reales |
| P2        | Operación           | Documentar backups, restore, rollback, soporte y respuesta a incidentes                     |

## 7. Checklist de aceptación para producción

- [ ] `bun install --frozen-lockfile` funciona en un entorno limpio.
- [ ] `npm run check`, `npm run test` y `npm run build` pasan localmente.
- [ ] `npm run check`, `npm run test` y `npm run build` pasan en CI; ESLint cubre los archivos modificados.
- [x] La API Supabase responde y las tablas principales son legibles desde el entorno configurado.
- [x] No hay secretos de servidor en el bundle cliente; el repositorio debe revisarse también con el gestor de secretos de CI.
- [ ] Todas las rutas críticas responden con navegación directa y refresh.
- [ ] Cada asset referenciado existe en `.output/public`.
- [ ] `sw.js`, `manifest.webmanifest` y `_headers` se despliegan junto a los assets.
- [ ] HTML, manifest y service worker no tienen caché inmutable.
- [ ] Los assets con hash tienen caché inmutable.
- [ ] RLS y aislamiento tenant/sucursal tienen pruebas negativas automatizadas.
- [ ] Migraciones, backups, restore y rollback fueron probados en staging.
- [ ] Logs y métricas están sanitizados y visibles para operación.
- [ ] Existe un piloto y un responsable de go/no-go.

## 8. Comandos de validación

```sh
bun install --frozen-lockfile
npm run check
npm run lint
npm run test
npm run build
npm run verify:supabase
find .output/public/assets -type f | sort
find .output/public -maxdepth 1 -type f | sort
```

> **Decisión recomendada:** mantener los hashes de Vite. Son los que garantizan que una nueva versión no reutilice accidentalmente JS/CSS antiguos. Lo que debe evitarse no es el hash, sino que el HTML, el service worker y los assets se generen en directorios distintos o que se construyan URLs manuales que no coincidan con los nombres generados.

## 10. Estado actualizado de base de datos y próximo gate

**Actualización:** 25 de septiembre de 2026, 19:00.

Los parches remotos no destructivos quedaron aplicados y registrados en Supabase. La verificación directa confirmó `rls_multiple_groups = 0` y `duplicate_groups = 0`. También se revocó el acceso de ejecución de helpers internos no usados directamente por el cliente, conservando los RPC públicos necesarios para login, carta, autoservicio y POS con token.

El advisor puede continuar mostrando funciones `SECURITY DEFINER` públicas intencionales, objetos GraphQL con grants REST y avisos de índices no usados. No deben resolverse mediante revocaciones o drops masivos: el siguiente trabajo requiere clasificar cada función por contrato público y revisar planes de consulta antes de retirar índices.

### Gate obligatorio antes de go-live

1. Instalar dependencias con `bun install --frozen-lockfile` y ejecutar typecheck, tests, build, ESLint de archivos modificados y escaneo de secretos.
2. Ejecutar pruebas negativas con dos tenants, dos sucursales y roles mínimos.
3. Probar login, POS, carta, autoservicio, cocina, caja, inventario, pagos, offline/outbox y webhooks.
4. Validar `/api/health` con variables reales de staging, backups, restore y rollback.
5. Revisar Password Protection, MFA, rate limiting, logs sanitizados y observabilidad.
6. Medir planes de consulta y sólo entonces decidir sobre índices marcados como no usados.
