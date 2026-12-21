# Plan de escalamiento modular de BJresto

**Estado del plan:** aprobado para ejecución incremental; las fases de código están pendientes salvo que se marque evidencia en esta lista.
**Objetivo:** reducir acoplamiento y cuellos de botella, y separar motores de negocio por dominio sin perder aislamiento multi-tenant, operación offline ni consistencia financiera.

## Decisiones que guían todas las fases

BJresto seguirá primero como un monorepo y un despliegue modular. La separación física en servicios, bases por tenant o colas independientes no es el objetivo inicial. Se hará sólo si las métricas, límites de escalamiento o requisitos de disponibilidad demuestran que un módulo necesita ciclo de despliegue o recursos propios.

PostgreSQL/Supabase sigue siendo la autoridad de identidad, tenant, sucursal, permisos, precios, caja y resultado financiero. Un `tenantId` o `branchId` guardado en URL, store, IndexedDB o payload permite particionar estado local; nunca concede acceso. El servidor debe resolver o validar el ámbito con las funciones canónicas, RLS y restricciones existentes.

Cada motor es un módulo de negocio con reglas y casos de uso propios, contratos de entrada/salida, adaptadores de infraestructura y UI. No es un microservicio ni una copia de tablas. Los componentes de un motor no importan directamente stores, tablas ni detalles privados de otro motor. La coordinación entre motores pasa por fachadas/casos de uso y eventos tipados.

La migración es por flujo vertical y conserva adaptadores temporales. No se elimina `usePos`, la cola offline ni contratos actuales hasta encontrar todos sus consumidores, migrar un recorrido completo y demostrar paridad con pruebas.

## Estado conocido y primer inventario

La base actual mantiene el POS global en `src/store/pos/`, la cola cliente en `src/lib/offline-queue.ts`, el contexto multi-tenant en `src/lib/tenant/`, servicios en `src/lib/services/`, contratos en `src/contracts/`, rutas/API en `src/routes/` y acceso Supabase en `src/integrations/supabase/`. Las reglas de acceso operativas están en `src/lib/access.ts`. El outbox duradero del servidor y los locks por sucursal existen en migraciones SQL y no deben confundirse con la cola offline del navegador.

Antes de extraer código, actualiza este inventario con búsquedas de imports y consumidores reales. Identifica para cada flujo sus tablas/RPC, políticas RLS, estado local, eventos realtime, tests, operaciones offline y pantallas. No inventes firmas ni estados a partir del frontend: confirma los contratos en migraciones y funciones presentes.

## Motores objetivo

| Motor                         | Responsabilidad principal                                                          | Riesgo de datos/operación                 | Orden sugerido                                           |
| ----------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------- |
| Plataforma SaaS               | contexto de tenant/sucursal, autenticación, capacidades, auditoría y ciclo de vida | transversal y de seguridad                | base compartida                                          |
| Garzonaje / salón             | mesas, sectores, asignación de garzón y estado visible del salón                   | operativo; concurrencia por mesa          | piloto                                                   |
| Pedidos                       | creación, líneas, modificaciones, descuentos autorizados y estado de pedido        | precio, orden y comandos offline          | después del piloto                                       |
| Cocina                        | cola de preparación, estados, tiempos y coordinación con pedidos                   | operación en tiempo real                  | después de pedidos                                       |
| Carta / catálogo              | productos, categorías, modificadores, disponibilidad y presentación pública        | lectura pública y cambios administrativos | extraer lectura temprano; escrituras bajo administración |
| Inventario                    | existencias, movimientos, proveedores y ajustes                                    | impacto en stock y auditoría              | después de contratos de producto                         |
| Administración de restaurante | sucursales, equipo, configuración operativa, permisos y reportes locales           | permisos y privacidad                     | después de fijar el kernel de tenancy                    |
| Caja / finanzas               | sesiones de caja, cobros, propinas, cierres, cortes y conciliación                 | máximo riesgo financiero                  | último motor transaccional                               |

Los motores pueden compartir contratos y componentes de UI sin compartir reglas. Las funciones reutilizables se mantienen en una plataforma común sólo cuando tienen semántica estable: scope verificado, permisos/capacidades, dinero, idempotencia, auditoría, errores, observabilidad y coordinación offline. Evita crear un `common` que se convierta en otro monolito.

## Estructura objetivo dentro del monorepo

Migrar gradualmente a una estructura por motor. No mover todo el repositorio en una sola entrega.

```text
src/
  app/                         # composición de rutas y navegación
  platform/
    tenant/                    # resolución y contexto validado
    auth/                      # sesión y capacidades; no autorización UI
    offline/                   # coordinator, QueueStore y protocolo común
    observability/             # request/correlation IDs y métricas sanitizadas
  modules/
    garzonaje/{domain,application,contracts,infrastructure,ui}/
    pedidos/{domain,application,contracts,infrastructure,ui}/
    cocina/{domain,application,contracts,infrastructure,ui}/
    carta/{domain,application,contracts,infrastructure,ui}/
    inventario/{domain,application,contracts,infrastructure,ui}/
    administracion/{domain,application,contracts,infrastructure,ui}/
    caja/{domain,application,contracts,infrastructure,ui}/
  shared/                      # primitivas verdaderamente transversales
```

La dirección de dependencias es `ui -> application -> domain`. La infraestructura implementa puertos definidos por aplicación/dominio y conecta Supabase, navegador, impresión o proveedores. `domain` no importa React, Zustand, Supabase, DOM ni módulos Node. `app` compone módulos, pero no contiene reglas de negocio. Mantén aliases y lint boundaries que hagan cumplir estas reglas.

## Fases y criterios de salida

### Fase 0 — Inventario y línea base — pendiente

- Mapear slices y consumidores de `usePos`, hooks, contextos y datos duplicados entre stores.
- Hacer mapa de dependencias por motor y registrar rutas, tablas/RPC, RLS, estados, comandos offline y eventos.
- Ejecutar y guardar la línea base de typecheck, tests, build y tamaño de bundle por ruta.
- Medir antes de optimizar: latencia p50/p95 de RPC, frecuencia de llamadas repetidas, consultas pesadas, locks/esperas de Postgres, renderizados, tamaño de estado global, errores y backlog de outbox/offline.
- Anotar los cuellos observados con evidencia, impacto, ámbito y métrica de aceptación. No asumir que una query, índice o servicio es cuello sólo por parecer complejo.

**Salida:** inventario revisado y lista priorizada de problemas medidos, sin cambios funcionales masivos.

### Fase 1 — Fronteras y contratos compartidos — pendiente

- Definir contratos runtime validados para identidad de operación, capacidades, errores, paginación, eventos y API entre UI y servidor.
- Fijar puertos para reloj, ID, logging, storage y repositorios cuando permitan tests aislados.
- Añadir reglas de imports: UI no importa server-only; un motor no importa internals de otro; todo acceso a datos pasa por su adaptador.
- Mantener las rutas actuales como fachadas de compatibilidad mientras los consumidores migran.

**Salida:** límites aplicados por lint/checks y contratos con tests; no cambian permisos ni respuestas remotas sin una migración explícita.

### Fase 2 — Estado de UI por motor y scope — pendiente

- Separar estado efímero de UI de datos remotos cacheables. React Query conserva lecturas remotas; stores pequeños conservan selección, formularios y transiciones.
- Crear stores mediante factories/providers ligados a `tenantId + sucursalId + actorId` ya validados.
- Al cambiar scope, abortar consultas anteriores, limpiar datos privados y descartar respuestas atrasadas. No conservar indefinidamente snapshots de otras sucursales.
- Migrar por consumidores, empezando con un módulo piloto. `usePos` queda como adaptador temporal sin reglas duplicadas.

**Salida:** las pruebas demuestran que A→B no filtra datos ni permite que respuestas tardías repueblen el store B.

### Fase 3 — Contrato y coordinador offline común — pendiente

- Separar cola local del navegador y outbox del servidor; son componentes distintos con garantías distintas.
- Versionar comandos tipados por motor con `commandId`, clave idempotente estable, `schemaVersion`, scope, agregado, secuencia y correlation/causation IDs.
- Persistir antes de reflejar una operación como pendiente. Nunca reasignar comandos al cambiar de tenant/sucursal.
- El coordinador aplica orden sólo por agregado dependiente, concurrencia limitada, backoff con jitter para fallos transitorios y bloqueo/resolución humana para errores de negocio.
- Evitar doble drenaje entre pestañas. Validar runtime en IndexedDB y en servidor. El efecto “una vez” depende de idempotencia transaccional del servidor; no prometer entrega exactamente una vez.
- Cada motor registra handlers/adaptadores sin implementar otra cola paralela.

**Salida:** pruebas de duplicación, reinicio, desconexión, migración de esquema, cambio de sucursal, dos pestañas y respuesta perdida tras commit.

### Fase 4 — Motor piloto: garzonaje / salón — pendiente

- Extraer lectura del salón, sectores y mesas, asignación y estados en un flujo vertical con UI, caso de uso, contrato, servicio, adaptador y tests.
- Revalidar sucursal y capacidad en servidor. Mantener reserva/orden y reglas de concurrencia con los contratos actuales.
- Introducir comandos offline sólo si una acción está permitida offline y tiene reconciliación definida. No enviar comandos viejos a la sucursal activa nueva.

**Salida:** recorrido de garzonaje equivalente, aislamiento tenant/sucursal probado y sin consumidores ocultos del slice migrado.

### Fase 5 — Pedidos, carta e inventario — pendiente

- Extraer pedidos por flujo completo; precios, descuentos y disponibilidad se vuelven a calcular o validar en servidor.
- Hacer que cocina e inventario consuman contratos/eventos de pedidos y productos, no stores compartidos ni queries privadas del motor de pedidos.
- Publicar eventos durables mediante outbox sólo cuando la operación de base y el evento deban confirmarse juntos.
- Mantener una proyección canónica por motor y aplicar invalidación selectiva; evitar recargar toda la app por cambios puntuales.

**Salida:** creación y edición offline/online reconciliadas, estados de cocina consistentes y movimientos de stock auditables.

### Fase 6 — Administración de restaurante y módulos SaaS — pendiente

- Separar configuración del restaurante, sucursales, equipo, permisos, trial, onboarding, reportes y branding según su propietario de negocio.
- Tratar la identidad pública (logo oficial, color y textos configurables) como configuración de onboarding por restaurante/sucursal. Las rutas públicas deben resolverla mediante el contrato SSR común, sin defaults ni condiciones por slug; pilotear con un local, comprobar el checklist de `docs/IDENTIDAD-PUBLICA-SUCURSALES.md` y repetirlo con una sucursal QA antes de escalar.
- Preservar separados los roles de plataforma y los roles operativos por sucursal.
- Resolver capabilities en backend; botones y rutas sólo reflejan autorización, no la conceden.
- Mantener carga global de plataforma fuera del scope operativo de una sucursal.

**Salida:** pruebas negativas de roles, acceso global/local y separación entre administración SaaS y operaciones del restaurante.

### Fase 7 — Caja y pagos — pendiente y bloqueada hasta contratos verificados

- Inspeccionar firmas, tablas, constraints, RLS, grants, locks y flujos de proveedor existentes antes de cambiar SQL.
- Definir operaciones atómicas e idempotentes compatibles con el esquema real para venta, pago, propina, caja y outbox cuando correspondan.
- Usar montos enteros en unidad menor. Recalcular precios en servidor. Validar sesión abierta, permisos y pertenencia de todos los IDs al mismo tenant/sucursal.
- Para pagos externos, modelar intención, autorización, captura, respuesta perdida y reconciliación como máquina de estados/saga. Una transacción PostgreSQL no revierte un cobro externo.
- Probar concurrencia, repetición idéntica, reutilización de clave con payload distinto y fallos inyectados en un staging autorizado.

**Salida:** revisión de seguridad y pruebas transaccionales/concurrentes sin escrituras parciales. No aplicar migraciones destructivas ni probar cobros en producción como parte de una refactorización.

### Fase 8 — Retirar el monolito lógico y medir necesidad de despliegue separado — pendiente

- Buscar referencias directas a `usePos`, slices antiguos, tipos duplicados, imports cruzados y fachada legacy.
- Eliminar sólo el código sin consumidores, con equivalencia cubierta por tests y artefacto de rollback.
- Repetir métricas de Fase 0 y comparar. Optimizar primero caching, consultas, partición de reads, bundles y llamadas duplicadas con evidencia.
- Considerar paquetes/workspaces o despliegue separado sólo si límites de dominio, ownership, SLO y carga lo justifican; mantener la base como autoridad y formalizar contratos/observabilidad antes de separar runtime.

**Salida:** no quedan dependencias del store global para dominios migrados; mejora medida sin regresión de permisos, offline o operación.

## Cómo priorizar cuellos de botella

Para cada candidato, agregar señal, reproducción, métrica inicial, objetivo, causa confirmada y forma de rollback. Corregir en este orden: consultas repetidas y cascadas de UI; payloads y bundle de rutas; lecturas costosas con explain/medición; contención por sucursal; límites de conexiones y trabajo fuera de transacción; materialización/particionado sólo con datos y plan de operación. Añadir índices únicamente con plan de consulta y evidencia. No introducir microservicios para ocultar una mala frontera o una consulta lenta.

El tablero mínimo por flujo debe distinguir errores de autorización, conflictos/idempotencia, latencia de RPC, tasa de reintentos, comandos pendientes y dead letters. No registrar tokens, PIN, cookies ni payloads financieros/privados.

## Reglas de ejecución para agentes

1. Lee este archivo y `AGENTS.md` antes de tocar límites de dominio, store, offline, RPC o escalamiento.
2. Continúa la primera fase pendiente y no bloqueada que corresponda al alcance pedido. Por defecto, implementa una fase o un flujo vertical por entrega; actualiza estado y evidencia en este archivo.
3. Antes del cambio, enumera consumidores, archivos, contratos remotos, riesgos de scope/offline/dinero y tests que cubrirán la fase.
4. No inventes tablas, funciones, columnas, permisos, estados ni comportamiento de producción. Si una firma real no se confirma, deja esa parte como bloqueada y no modifiques SQL.
5. Conserva tests positivos y negativos por tenant/sucursal/rol. Ejecuta typecheck, tests relevantes, lint de archivos modificados, build y `git diff --check`.
6. Para SQL, proveedores de pago, cambios destructivos, credenciales o operación remota, usa sólo un entorno QA explícito y una autorización que cubra la acción exacta.
7. Registra al cerrar cada fase: fecha, commit/PR, archivos principales, pruebas con resultado, métrica antes/después, riesgos abiertos y siguiente fase. No marques una fase terminada sólo porque compiló.

## Registro de avance

| Fase                            | Estado    | Evidencia / commit                                                                 | Bloqueos                            |
| ------------------------------- | --------- | ---------------------------------------------------------------------------------- | ----------------------------------- |
| 0. Inventario y línea base      | Pendiente | Plan creado; falta inventario actualizado por imports y métricas                   | Ninguno registrado                  |
| 1. Fronteras y contratos        | Pendiente | —                                                                                  | Espera Fase 0                       |
| 2. UI por motor/scope           | Pendiente | —                                                                                  | Espera Fases 0–1                    |
| 3. Offline coordinator          | Pendiente | Diseño previo disponible en conversaciones/docs; cotejar contra contratos vigentes | Espera Fases 0–2                    |
| 4. Garzonaje / salón            | Pendiente | —                                                                                  | Espera contratos y piloto de scope  |
| 5. Pedidos, carta e inventario  | Pendiente | —                                                                                  | Espera motor piloto                 |
| 6. Administración               | Pendiente | —                                                                                  | Espera kernel de tenant/capacidades |
| 7. Caja y pagos                 | Pendiente | —                                                                                  | Revisión real de SQL/QA requerida   |
| 8. Retiro del monolito / escala | Pendiente | —                                                                                  | Espera migración y métricas         |
