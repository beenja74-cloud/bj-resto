# Continuidad para agentes — cómo retomar BJresto sin perder contexto

> **Lee esto primero en cada sesión nueva.** Es el punto de entrada único para cualquier agente (Lovable, Bolt, Codex, Claude u otro) que continúe el trabajo. Resume qué se está construyendo, en qué estado quedó, cómo trabajar sin pisar a otros agentes y qué sigue. Instantánea: **26-12-2026** (base `265fa4b`). Las cifras y estados de producción cambian: vuelve a verificar antes de actuar.

## 1. Qué es y qué estamos construyendo

BJresto es un SaaS multi-tenant y multi-sucursal para restaurantes (TanStack Start + React + Zustand + Supabase/RLS, desplegado en Cloudflare Workers). El trabajo en curso tiene dos ejes:

1. **Refactor modular por motores** (garzonaje, pedidos, cocina, carta, inventario, caja, administración, plataforma): cada motor con su store/fachada, su servicio de datos con scope de servidor y contratos explícitos; los motores se comunican por eventos de dominio, no llamándose entre sí. Plan canónico: [`PLAN-ESCALAMIENTO-MODULAR.md`](PLAN-ESCALAMIENTO-MODULAR.md).
2. **Robustez operativa del POS**: cola offline con coordinador único, IDs de línea estables cliente↔servidor, motor de errores por sucursal/rol/usuario y avisos de conexión amables.

Reglas de producto que no se negocian: la autorización vive en Postgres (RLS/RPC), nunca en el navegador; los planos de roles plataforma (`superadmin`/`dueno`/`operador`) y operación (`admin`/`encargado`/`garzon`/`cocina`) no se mezclan; dinero, pagos y cierres son críticos (ver `AGENTS.md` § Precaución reforzada).

## 2. Orden de lectura (10 minutos)

1. Este archivo.
2. [`../AGENTS.md`](../AGENTS.md) — contratos de autorización, prevención de errores repetidos, precaución con dinero y tabla de avance.
3. [`PLAN-ESCALAMIENTO-MODULAR.md`](PLAN-ESCALAMIENTO-MODULAR.md) — fases, registro de avance con evidencia y diseños listos para ejecutar (p. ej. RPC atómico de inventario).
4. [`../CONTEXTO-AGENTES.md`](../CONTEXTO-AGENTES.md) y [`MAPA-CONTEXTO-PROGRESO-APP.md`](MAPA-CONTEXTO-PROGRESO-APP.md) — producto, SQL, rutas y pendientes operativos.
5. Si tocas roles: [`MAPA-USUARIOS-ROLES-Y-TENANTS.md`](MAPA-USUARIOS-ROLES-Y-TENANTS.md) y [`../PLATFORM-ROLES.md`](../PLATFORM-ROLES.md).

## 3. Mapa rápido del código por motor

| Motor             | Fachada UI (usar en pantallas)                                                           | Servicio de datos                                      | Notas                                                                                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Garzonaje / salón | `src/modules/garzonaje/store.ts` (`useGarzonaje`)                                        | `src/lib/services/mesa-service.ts`                     | Slice `tables`                                                                                                                                     |
| Pedidos           | `src/modules/pedidos/store.ts` (`usePedidos`)                                            | `src/lib/services/pedido-service.ts`                   | Dinero: precaución reforzada. Publica `pedidos.*`                                                                                                  |
| Cocina            | `src/modules/cocina/store.ts` (`useCocina`)                                              | `src/lib/services/cocina-service.ts`                   | **Única puerta de escritura de cocina** (envío, entrega, prioridad). Publica `cocina.comanda_entregada`; no toca stock                             |
| Carta             | `src/modules/carta/store.ts` (`useCarta`)                                                | `src/lib/services/carta-service.ts`                    | **Única puerta de escritura de carta** (validación de precios, tolerancia a migraciones, importar/vaciar). Publica `carta.disponibilidad_cambiada` |
| Inventario        | `src/modules/inventario/store.ts`, `proveedores-store.ts`                                | `src/lib/services/inventario-service.ts`               | Consume `cocina.comanda_entregada` en `src/store/pos/consumers/inventory.ts`. Sólo online                                                          |
| Caja / finanzas   | `src/modules/caja/store.ts` (`useCaja`)                                                  | `src/lib/services/caja-service.ts`                     | **No tocar el slice `payments` sin staging**                                                                                                       |
| Administración    | `src/modules/administracion/store.ts` (`useAdministracion`)                              | `src/lib/saas/*` (barrel `@/lib/saas`)                 | `saas.ts` separado por dominio: `nucleo`, `equipo`, `publico`, `planes`, `cuentas`, `registros`, `accesos`                                         |
| Plataforma        | `src/platform/sync/pos-sync.ts` (`usePosSync`)                                           | `src/platform/events/bus.ts`, `src/platform/offline/*` | Contratos en `src/contracts/`                                                                                                                      |
| Errores / avisos  | `src/lib/error-engine.ts`, `src/components/pos/ErrorsPanel.tsx`, `ViewErrorBoundary.tsx` | Bitácora `/logs`                                       | Avisos de conexión en la barra offline del POS                                                                                                     |

`usePos` (`src/store/pos-store.ts`) es el adaptador interno: ESLint prohíbe usarlo en `components`, `routes` y `hooks`. Nuevas pantallas usan la fachada del motor con selector por campo.

## 4. Cómo trabajar sin pisar a otros agentes

- **Varios agentes escriben en `main`** (Lovable vía API de GitHub, Bolt y otros). Antes de editar y otra vez antes de subir: compara el SHA remoto de `main` con tu base. Si avanzó, rebasa/rehaz sobre el nuevo `main`; nunca fuerces el push.
- Commits pequeños y verticales (un motor o flujo por commit), mensaje en español con prefijo convencional (`feat:`, `fix:`, `refactor:`, `docs:`).
- Mínimo antes de subir: `pnpm check && pnpm test && pnpm build`, Prettier + ESLint sobre los archivos tocados y `git diff --check` (detalle en `AGENTS.md` § Prevención de errores repetidos).
- Tras subir: espera **Cloudflare Workers Builds** y **Validate** en verde para ese SHA antes de declarar el trabajo terminado.
- Las migraciones SQL **no se aplican solas**: se dejan en `supabase/migrations/` y el dueño las aplica. Di siempre en la entrega si hay una migración pendiente de aplicar.
- Sin acceso a Supabase ni al POS real no se puede verificar producción: indica qué probar a mano en lugar de afirmar que funciona.

## 5. Historial de iteraciones (más reciente arriba)

| Fecha      | Commit                       | Qué se hizo                                                                                                                                                                                                                                                                                                                                                  |
| ---------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 26-12-2026 | este commit (base `0dc961a`) | Landing sin saltos forzados entre secciones; en `/pedido/$tableId`, barra inferior con líneas de la mesa, scroll interno y espacio dinámico para que la carta no quede debajo. `pnpm check`, `pnpm test`, `pnpm build`, Prettier, ESLint focalizado y `git diff --check` pasaron localmente. |
| 26-12-2026 | este commit (base `265fa4b`) | Panel QR de clientes con manejo de errores integrado, fallback manual, rechazo de QR de mesa y descarte A→B de búsquedas tardías. Sólo confirma fichas existentes de la sucursal activa; no fusiona ni crea identidades. 14 pruebas focalizadas, `pnpm check` y ESLint de los archivos tocados pasaron. Cámara física, RLS/backend y staging no verificados. |
| 24-12-2026 | este commit                  | Correlación de `pedidos.linea_anulada` con cocina mediante `orderLineId` + `orderLineClientKey` persistidos en el JSON de la comanda; el evento distingue `queuedOffline`. Sin consumidor ni promesa de entrega entre equipos.                                                                                                                               |
| 24-12-2026 | este commit                  | Cocina escribe sólo vía `cocina-service` (envío con fallback a base antigua, `marcarEnviadas` por id o `client_key`, entrega y prioridad tolerantes; reglas de entrega puras con pruebas); consumidor de `carta.disponibilidad_cambiada`: al agotar un producto avisa qué mesas lo tienen sin enviar (sólo aviso, no anula ni toca montos)                   |
| 24-12-2026 | `500a334`                    | Carta escribe sólo vía `carta-service` (validación de precios/agregados/variaciones, reversión optimista, importar/vaciar por servicio), evento `carta.disponibilidad_cambiada`; `src/lib/saas.ts` separado en 7 dominios con barrel compatible y prueba; esta guía de continuidad                                                                           |
| 24-12-2026 | `76b7061`                    | Bus de eventos de dominio (Zod, dedupe, aislamiento); cocina→inventario desacoplados por `cocina.comanda_entregada`; pedidos publica envío a cocina y anulación                                                                                                                                                                                              |
| 23-12-2026 | `b09818a`                    | Proveedores/compras en el motor de inventario; `useAdministracion`, `usePosSync`; 0 pantallas sobre `usePos` (ESLint lo prohíbe)                                                                                                                                                                                                                             |
| 23-12-2026 | `a0ab117`                    | Avisos de conexión amables en el POS; fachada `usePedidos`                                                                                                                                                                                                                                                                                                   |
| 23-12-2026 | `7ff86ca`                    | Motor de errores por sucursal → rol → usuario → flujo; panel en `/logs` y registros SaaS; `ViewErrorBoundary`                                                                                                                                                                                                                                                |
| 22-12-2026 | `a7a16cf`                    | Migración `20261222140000_order_line_id_from_client_key.sql` (línea guarda el id del equipo; **ya aplicada por el dueño**); pruebas de anular/priorizar offline justo después de agregar                                                                                                                                                                     |
| 22-12-2026 | `37bb31d`                    | Fix de líneas duplicadas en cocina vs. cuenta (adoptar id del servidor; filtros por `id` o `client_key`)                                                                                                                                                                                                                                                     |
| 22-12-2026 | `a32a460`, `1f7b5c9`         | Logos SaaS nuevos en headers, `/auth`, `/entrar` y manifest (no en espacios de tenant)                                                                                                                                                                                                                                                                       |

## 6. Qué sigue (en orden; marca aquí lo que cierres)

**Sin staging (cualquier agente puede hacerlo ahora):**

1. **Administración (30 % → 40 %)**: crear `src/modules/administracion/` servicios/fachadas por dominio sobre `src/lib/saas/*` (equipo, sucursales, planes) y migrar los paneles de `/equipo` y `/saas` a consumirlos; kernel de capacidades leyendo `src/lib/access.ts` (sin conceder permisos en cliente).
2. **Pedidos (50 % → 55 %)**: vínculo implementado y probado: `OrderLine` conserva `id`/`clientKey`, las líneas JSON de cocina guardan ambas y `pedidos.linea_anulada` publica ambas más `queuedOffline`. Falta consumidor no destructivo; acordar si Cocina confirmará o sólo recibirá aviso antes de aplicar acciones, sin borrar evidencia ni tocar cantidades/montos. El bus sigue en proceso y no garantiza entrega entre equipos/recargas; eso requiere realtime/outbox. Mover escrituras restantes del slice `orders` a `pedido-service` **sin tocar cálculo de totales**.
3. ~~**Cocina (55 % → 65 %)**: servicio de estados de comanda~~ ✅ hecho. Siguiente: store propio de comandas para salir de `usePos`.
4. ~~**Carta**: consumidor local de `carta.disponibilidad_cambiada`~~ ✅ hecho (aviso en el equipo que marca el agotado). Llevarlo a otros equipos requiere realtime/outbox; `CartaView` pública sigue fuera del alcance (es lectura pública por RPC allowlisted).
5. **Plataforma**: retirar `usePos` del todo (Fase 8) cuando cada fachada tenga su store propio.

**Requieren staging autorizado (no hacer en producción):**

- RPC atómico `inventory_adjust_stock` con idempotencia (diseño completo en el plan, Fase 5, Trabajo 2).
- Cualquier cambio en caja/pagos (`payments` slice, `pos_checkout`).
- E2E multi-dispositivo, dos pestañas, RLS negativo por rol y dos tenants.
- Transporte durable del bus (outbox) para eventos que deban confirmarse con la escritura.

**Pendientes del dueño / preguntas abiertas:**

- Pruebas manuales en el POS sin wifi: agregar y anular enseguida; agregar y cambiar prioridad; al reconectar, Caja debe reflejarlo.
- Validación manual del QR en navegador móvil seguro: permiso/denegación de cámara, lectura QR de cliente, rechazo de QR de mesa, búsqueda manual y cambio A→B mientras la consulta está pendiente; probar además el RPC con sesión y sucursal autorizadas en staging. No usar perfiles reales ni concluir vínculo de producción hasta verificar la evidencia.
- Mesa Q2: confirmar si eran uno o dos Avocado Chicken antes de cobrar (no corregir montos sin autorización).
- ¿Poner el logo SaaS nuevo también en `/ingreso`? (pendiente de respuesta).
- Revisar el job `bjresto-expire-demos` contra días pagados (`saas_dias`) antes de tocarlo.
- `node scripts/verify-qa-regressions.mjs` marca FAIL «demo usa SSR desactivado» (ya estaba así antes de la tanda de cocina; `/demo` no declara `ssr: false`). Revisar si fue intencional antes de cambiarlo.

## 7. Al cerrar cada iteración (checklist obligatorio)

1. Actualiza la fila del historial (§5) con fecha y SHA, y marca/edita §6.
2. Actualiza en el **mismo commit** las tablas de avance de `README.md`, `AGENTS.md` y `PLAN-ESCALAMIENTO-MODULAR.md` (mismos porcentajes en los tres; son de código local con tests, no de producción).
3. Anota pruebas ejecutadas y su resultado, migraciones pendientes de aplicar y lo que quedó sin verificar en navegador o en Supabase.
4. No guardes aquí IDs de clientes, montos reales, tokens, PIN ni datos personales.
