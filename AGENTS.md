> **Agentes: empiecen por [`docs/CONTINUIDAD-AGENTES.md`](docs/CONTINUIDAD-AGENTES.md)** — estado actual, historial de iteraciones, qué sigue y checklist de cierre.

- Resolve public startup branding through a root loader and a public server function before SSR, then reuse that snapshot during hydration; this prevents cached/default/global styles from flashing sequentially without touching the external database.
- Keep branding normalization and CSS calculation browser-safe with lazy browser-client imports; SSR must use the same validated palette and typography as interactive updates.
- Only operational and staff-entry routes inherit a stored branch into the URL; public and global-management destinations keep their own URLs so shared links cannot carry a previous restaurant's context.
- Connection health probes share in-flight work and short-lived results, with bounded exponential recovery delays; operational polling is not a database keep-alive scheduler.

- Centralize entry destinations and session continuation URLs in entry-routing; preserve return screens through access selection, but branch hints never override verified staff assignments.
- Use SessionControls for workplace exits: pause live subscriptions, block pending offline operations, clear private query state, and reload before changing branches.
- Reverify chief assignments when selecting a workplace and resolve the target role without cached authorization; this prevents revoked access and previous-branch state from carrying into a switch.
- Generate the offline worker into .output/public with no HTML fallback; register only through offline-app and refuse preview/dev/iframe contexts, because cached app shells must never mask editor changes.
- Use content-hashed client assets for offline deployment and one public manifest without changing installed start_url; this keeps asset revisions safe on the published hosting platform.
- LAN printing uses a device/branch-paired HTTPS bridge with explicit printer and origin allowlists; never POST HTTP to a raw ESC/POS TCP port or route LAN traffic through the cloud.
- Persist successfully read printer profiles per tenant for outages; failed cloud reads must not erase the last confirmed configuration.
- Import presentation photography through asset pointers, prioritize only the cover and lazy-load section images; this keeps media lightweight without changing stored branding.

- Keep local agenda and reservation queries keyed by explicit branch slug; public QR dialogs must not unmount the menu or change table parameters, and reservation data is accessible only through assignment-checked RPCs.

## Authorization contract for agents

- Keep two role planes separate. Platform roles are `superadmin`, `dueno` and `operador`; tenant-operational roles are `admin`, `encargado`, `garzon` and `cocina`. A platform role must never be silently normalized into an operational staff role.
- `superadmin` is the global SaaS team. When authenticated and operating a selected branch, its effective UI session is administrative (`kind: "admin"`, `role: "admin"`, all operational views) and must retain `platformRole: "superadmin"`. Platform access still comes from canonical Supabase RPCs/RLS, not localStorage or UI checks.
- Operational view ceilings are: `admin` all local views; `encargado` mesas, caja, cocina, inventario, carta, propinas, premios, cortes and dashboard; `garzon` mesas, caja propia, carta, propinas and premios; `cocina` cocina, carta and inventario read-only. Assigned views can reduce access, never raise the ceiling.
- Sensitive capabilities must use `can()` and the role ceiling: `equipo`, menu editing, local finances, all/own cash, voids, discounts, cash closing, inventory edit/read, tables, kitchen, printers and logs. Do not gate a capability only by rendering or by an assigned view.
- `mesas_crear` is the explicit exception for salon setup: every authenticated operational session may create sectors and tables inside its resolved branch; it does not grant access to other branches or the ability to intervene in another waiter's tables.
- Use `entryDestination()` for post-login routing and preserve only validated same-branch return paths. Protected operational routes use `AppShell`; `/equipo` uses `saas_mi_rol()` for platform access.
- Before changing authorization, update `src/lib/access.ts`, its tests, `PLATFORM-ROLES.md`, and this contract. Verify TypeScript, the full Vitest suite, build, `git diff --check`, and at least anonymous protected-route redirects. Never add credentials or bypass RLS.

## Prevención de errores repetidos

- Antes de editar o hacer push, sincroniza el estado remoto: `git fetch origin main`, revisa `git log --oneline HEAD..origin/main` y sólo usa `git merge --ff-only origin/main` si la copia local está atrasada. Nunca hagas push a ciegas sobre un `main` que avanzó en GitHub.
- Los nombres de rutas TanStack con `$` deben ir siempre entre comillas en comandos de shell, por ejemplo `git add 'src/routes/c.$sucursal.tsx'`. Sin comillas Bash elimina `$sucursal` y produce un `pathspec` incorrecto.
- Prettier es parte del contrato de ESLint (`eslint-plugin-prettier`) y usa `printWidth: 100`, comillas dobles, punto y coma y `trailingComma: "all"`. Después de modificar TS/TSX/JS ejecuta `pnpm exec prettier --write <archivos-modificados>`, luego `git diff --check` y ESLint sobre exactamente esos archivos antes del commit.
- CI no hace lint global: calcula los archivos JS/TS modificados desde el SHA base y ejecuta ESLint sobre ellos. Reproduce esa validación localmente con `git diff --name-only -z HEAD~1...HEAD -- '*.js' '*.jsx' '*.ts' '*.tsx' '*.mjs' '*.cjs' | xargs -0 --no-run-if-empty ./node_modules/.bin/eslint` (ajusta el SHA base cuando haya varios commits).
- El mínimo previo a push es `pnpm check && pnpm test && pnpm build && pnpm exec prettier --check <archivos-modificados> && git diff --check`. Si el cambio toca seguridad, ejecuta también `node scripts/verify-security-contract.mjs`; si toca Supabase, `node scripts/verify-supabase-layout.mjs` y el smoke check disponible.
- Tras hacer push, comprueba que `git rev-parse HEAD` coincida con `git ls-remote origin refs/heads/main`; después consulta `gh run list --repo beenja74-cloud/bj-resto --branch main --commit <sha>` y no declares el trabajo terminado hasta que el workflow `CI` esté `completed` con `conclusion: success`.
- En migraciones SQL no uses nombres históricos sin comprobarlos. Antes de `CREATE OR REPLACE`, inspecciona firma y existencia en `pg_proc`; verifica que las funciones llamadas por la migración existan y que sus firmas coincidan. Si una migración remota se corrige manualmente, crea inmediatamente una migración versionada equivalente en `supabase/migrations/` y publícala.
- En PL/pgSQL, después de `SELECT INTO v_actor` o cualquier record, comprueba `FOUND` en una rama separada antes de leer `v_actor.campo`; nunca combines `NOT FOUND` con acceso a un campo del record. Para actores administrativos usa variables/valores escalares y deja explícito el fallback de superadmin para evitar `record "v_actor" is not assigned yet`.
- Las consultas de validación Supabase deben limitar lecturas (`LIMIT` explícito), seleccionar sólo las columnas necesarias y probar el contexto real de tenant/sucursal. Una ejecución SQL sin JWT no representa a un superadmin autenticado: no la presentes como prueba de permisos de usuario.
- Las pruebas reversibles de mesas, personal o pagos requieren sesión autenticada del tenant correcto, identificadores QA inequívocos y limpieza confirmada. Si el navegador se congela o falta una precondición, reporta la prueba como no concluyente; no inventes un resultado ni uses datos de otra sucursal.
- En ESLint flat config, cuando dos bloques configuran la misma regla (`no-restricted-imports`) para un archivo, **gana el último bloque**: el anterior no se fusiona. Por eso la frontera más estricta (`domain/application`) va al final de `eslint.config.js`, y la prueba `src/contracts/boundaries.test.ts` verifica con ESLint programático que los bloqueos realmente disparan (un probe vacío = regla pisada, no código correcto).
- Antes de editar un archivo existente, léelo con la herramienta de lectura en esta sesión. Editar «a ciegas» desde un grep falla o deja reemplazos parciales; tras cada edición grande, relee el tramo tocado y confirma que no quedaron referencias colgadas (imports sin uso, variables declaradas fuera de orden).
- Cola offline: el coordinador común (`src/platform/offline/coordinator.ts`) es el único motor de estado/persistencia/drenaje de `src/lib/offline-queue.ts`. No reimplementes lease, backoff ni drenaje en la cola: usa los puertos (`persist`, `acquireLease`, `activeSlug` resuelto por `pos_scope_operativo`). El lease entre pestañas es Web Locks (`src/platform/offline/lease.ts`); el fallback localStorage es explícitamente no atómico y nunca debe presentarse como garantía «una vez» (la garantía fuerte es la idempotencia del servidor).
- Hooks por motor (Fase 2): los consumidores nuevos usan `useGarzonaje`/`useCocina`/`useCarta`/`useCaja`/`useInventario` con selector por campo, nunca `usePos()` completo. Al migrar un consumidor, conserva su forma de lectura (si usaba selectores por campo, el hook de motor también los usa; si desestructuraba el store completo, el hook de motor devuelve su slice). Caja/pagos ya migró a `useCaja` (`src/modules/caja/store.ts`) como fachada sin reglas duplicadas: `pay`/`voidPayment` siguen siendo los del slice `payments` (el servidor recalcula el monto en `pos_checkout`, llave idempotente por cobro, snapshot offline congelado y motivo obligatorio para anular); nunca copies esas reglas a la fachada ni presentes el `amount` de preview como total cobrado. Pedidos sigue pendiente de lote propio con la misma precaución reforzada de dinero.
- Scope A→B: ningún store por motor conserva datos de otra sucursal. Al cambiar de tenant/sucursal/actor, el slice se vacía vía `bjresto:tenant-change` y las cargas tardías se descartan con la guarda de `src/modules/scope-guard.ts` (marca scope+generación antes de cargar; si el scope cambió al resolver, no se aplica el resultado). Probar siempre un caso A→B donde la respuesta de A llega después del cambio.

## Precaución reforzada: pedidos, caja y dinero

- Trata cualquier cambio en líneas de pedido, totales, anulaciones, pagos o cierre de mesa como una operación financiera crítica. Antes de intervenir, identifica la orden abierta por la combinación exacta de ticket, mesa, sucursal y tenant; si hay ambigüedad, detente y pide aclaración. Nunca elimines el prefijo del ticket ni infieras que un pedido pertenece a una mesa sólo por su número.
- Antes de cobrar o corregir, consulta el estado actual en la base de datos: orden y mesa, líneas activas (`annulled_at IS NULL`), cantidades y precios, modificadores que afecten el total, evidencia de cocina y pagos no anulados. Reconcilia el cálculo con la lógica vigente de checkout; no confíes sólo en una pantalla, un cálculo previo o una instantánea anterior.
- No borres físicamente líneas históricas ni edites silenciosamente evidencia. Usa el flujo/RPC autorizado para anulaciones. Una reconstrucción histórica que afecte el monto requiere autorización explícita, precio respaldado por datos confiables e inserción única e idempotente con `source` y nota de auditoría que identifiquen el motivo y la evidencia relacionada; no falsifiques la identidad de quien aprobó o ejecutó la acción.
- Haz correcciones y cobros con precondiciones atómicas: bloquea la orden/mesa cuando corresponda, confirma que sigue abierta y sin pago, impide duplicados y aborta si cualquier valor cambió. No crees pagos ni cierres la mesa cuando sólo se pidió verificar o preparar un ticket.
- Después de toda escritura, ejecuta una consulta independiente para confirmar las líneas persistidas, el total recalculado, el estado de mesa/orden y los pagos. No uses un agregado de la misma sentencia de inserción como prueba del total final. Un ticket previo al cobro debe decir claramente “pendiente de cobro / no pagado”; nunca lo presentes como recibo de pago o cierre confirmado.
- Si cocina, cuenta del garzón y pagos no coinciden, detén el checkout, conserva las evidencias y escala la discrepancia. No improvises importes, no dupliques cargos y no marques la mesa como pagada para hacer desaparecer una inconsistencia.

## Plan de escalamiento modular

- Antes de trabajar en separación de dominios, despliegues independientes, estado global, sincronización offline o cuellos de botella, lee `docs/PLAN-ESCALAMIENTO-MODULAR.md`.
- Continúa la primera fase pendiente y no bloqueada que corresponda al alcance solicitado. Trabaja por fase o flujo vertical; actualiza allí el estado, pruebas, métricas, commit/PR, riesgos y bloqueos de cada entrega.
- La arquitectura objetivo es horizontal, liviana y granular: los dominios deben tener límites claros, ownership de datos, contratos explícitos y despliegues independientes. Se permite un monorepo; no acoples todos los servicios a un único runtime ni a ciclos de release compartidos. No fragmentes por tabla ni crees una base física por tenant por defecto.
- Nunca uses IDs o scope del cliente como autorización. Mantén verificación tenant/sucursal/rol en servidor y la caja/pagos para una fase posterior con contratos SQL reales, idempotencia y QA autorizado.
- Para orientarte sobre módulos, rutas, flujos SaaS y trabajo pendiente, consulta `docs/MAPA-CONTEXTO-PROGRESO-APP.md`; sus estados de producción son una instantánea fechada y deben volver a verificarse antes de actuar.

### Avance del escalamiento por módulo y motor (guía permanente para agentes)

- Esta tabla es la guía de continuidad de la refactorización: antes de elegir el siguiente lote, lee el módulo de menor avance no bloqueado y su fila «Qué falta» en `docs/PLAN-ESCALAMIENTO-MODULAR.md`. Al cerrar cada entrega, actualiza en el **mismo commit** esta tabla, la del `README.md` y el registro del plan, con la fecha y el SHA; nunca subas un porcentaje sin evidencia local verificable (tests/build/CI) ni lo presentes como avance de producción.
- Instantánea al 26-12-2026 (pie de pedido con líneas visibles y espacio dinámico para la carta; porcentajes modulares sin cambio). **Avance global de código: ~75 %** (código local con tests, no producción).

| Módulo / motor                      | Avance | Siguiente paso sugerido                                                                                        |
| ----------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------- |
| Plataforma SaaS / kernel            | 63 %   | Transporte durable del bus (outbox) y separación de dominios SaaS; E2E de roles en staging                     |
| Garzonaje / salón                   | 80 %   | Pie de `/pedido/$tableId` lista líneas y reserva altura real al menú; paridad E2E y reconciliación offline     |
| Pedidos                             | 50 %   | Vínculo dual probado; falta consumidor acordado, entrega durable y escrituras vía `pedido-service`             |
| Cocina                              | 65 %   | Store propio de comandas (salir de `usePos`); aviso realtime entre equipos                                     |
| Carta / catálogo                    | 65 %   | Aviso de agotado entre equipos (hoy sólo en el equipo que lo marca; requiere realtime/outbox)                  |
| Inventario                          | 55 %   | RPC atómico `inventory_adjust_stock` con idempotencia (sólo staging); mover el descuento por comanda a ese RPC |
| Administración                      | 30 %   | Paneles `/equipo` y `/saas` sobre servicios de `src/lib/saas/*`; kernel de capacidades                         |
| Caja / finanzas                     | 25 %   | Verificar contratos SQL/QA en staging antes de tocar el slice; pagos externos como máquina de estados          |
| Offline / coordinador (transversal) | 90 %   | E2E real dos pestañas/dispositivos y reinicio en staging                                                       |

- Por fase: Fase 0 Inventario 100 % · Fase 1 Fronteras 92 % · Fase 2 UI por motor 85 % · Fase 3 Offline 90 % · Fase 4 Garzonaje 80 % · Fase 5 Pedidos/carta/inventario 60 % · Fase 6 Administración 20 % · Fase 7 Caja/pagos 25 % (solo fachada UI `useCaja`, slice de dinero intacto) · Fase 8 Servicios independientes y escalamiento horizontal 10 %.
- Orden de continuación recomendado (detalle en `docs/CONTINUIDAD-AGENTES.md` §6): administración por dominio → consumidores de `pedidos.*` y `carta.*` → servicio de estados de cocina → retirar `usePos` del todo (Fase 8) → inventario/caja SQL sólo con staging autorizado. Ya no quedan pantallas sobre `usePos`: ESLint lo prohíbe en `components`/`routes`/`hooks`. Ningún motor se declara cerrado sin E2E en staging, RLS negativo y paridad verificada.

### Escáner QR de clientes POS (flujo local; sin asociación global)

- Flujo UI explícito: cámara → lectura QR → búsqueda en la sucursal activa → confirmar la ficha local. `ClienteQrPanel` usa `pos_cliente_qr_buscar`; formatos compatibles: teléfono/correo simple o URL con `telefono`, `phone` o `email`. Rechaza QR de mesa y URLs sin identidad compatible.
- El POS sólo reconoce una ficha existente dentro del scope autorizado; no crea clientes, no fusiona perfiles y no vincula identidades entre sucursales/tenants por teléfono o correo. Si no hay ficha local, orientar al cliente a registrarse/vincularse desde su portal con Google, correo verificado y consentimiento explícito. No crear migración ni ampliar el RPC por este flujo.
- Los errores de cámara, lector, identidad, búsqueda y asociación pasan por `src/lib/cliente-qr-errors.ts` y `reportFlowError`; bitácora/códigos sin teléfono, correo, QR crudo ni mensaje remoto. Ante `bjresto:tenant-change`, limpiar ficha y cancelar resultados pendientes; probar siempre A→B con respuesta tardía de A.
- El lector necesita contexto seguro, permiso de cámara y `BarcodeDetector`; si el navegador no lo soporta o el usuario deniega permiso, mantener búsqueda manual por teléfono/correo. La implementación local y sus pruebas no prueban cámara física, RLS ni backend desplegado: reportarlos como pendientes hasta verificar navegador y staging autorizado.

### Futura implementación de tenancy, mensajería e Instagram

- Esta sección guía iteraciones futuras. Si el alcance de una tarea es documental, no crear migraciones, servicios, credenciales ni integraciones.
- Antes de implementar, inspecciona `roadmap.md`, `docs/ARQUITECTURA-SAAS.md`, `docs/MAPA-USUARIOS-ROLES-Y-TENANTS.md`, `docs/PLAN-ESCALAMIENTO-MODULAR.md`, las migraciones, `pos_command_outbox`, RPC `pos_outbox_*` y `supabase/functions/bjresto-outbox-worker/README.md`. Reutiliza las entidades y garantías que ya existen; no dupliques kernel, clientes, rewards ni colas.
- El modelo canónico relaciona `saas_restaurantes` con `saas_sucursales`. `tenant_id` identifica el restaurante; `sucursal_id`, el alcance operativo. Cada nuevo dato tenant-scoped debe validar ambos en servidor, aplicar RLS e impedir relaciones cruzadas con constraints y pruebas negativas. El `tenant_id` enviado por el navegador nunca autoriza.
- Define servicios con ownership de datos y despliegues independientes. Un servicio no lee ni escribe tablas privadas de otro. Antes de extraer un dominio, documenta en ADR su responsabilidad, datos, contrato, seguridad servicio-a-servicio, despliegue, observabilidad, fallos y ruta de migración. Un clúster gestionado común sólo es válido con propiedad explícita y acceso por contrato.
- Al diseñar la base de eventos, clientes y fidelización, inspecciona lo existente antes de proponer tablas. El modelo lógico contempla eventos con `tenant_id`, local opcional, estado y fechas; inscripciones con cliente opcional y clave idempotente; asistencias verificadas únicas por inscripción; perfiles/contactos y consentimientos por Tenant; compras referenciadas; cuentas/reglas de fidelización; ledger append-only; recompensas y canjes. Los nombres físicos se deciden en ADR tras revisar tablas/RPC existentes.
- Las relaciones entre esos datos usan claves tenant-aware. Mantén `sucursal_id` nullable sólo en registros realmente compartidos por todo el Tenant, valida FK compuestas `(sucursal_id, tenant_id)` donde aplique y añade `tenant_id` a contratos/eventos. No fusiones perfiles, reservas, compras ni puntos entre tenants por coincidencia de email, teléfono o nombre.
- Evoluciona el outbox durable existente de forma compatible; no agregues otra cola sin ADR. Escribe el cambio de negocio y el outbox en la misma transacción. Versiona `event_id`, `event_type`, `schema_version`, `occurred_at`, tenant/local, agregado, idempotency key y correlation/causation IDs. Mantén el payload mínimo, sin PII, tokens ni secretos.
- Asume entrega al menos una vez. Implementa deduplicación/inbox por consumidor, reintentos con backoff, DLQ y replay seguro. Prueba caída tras commit, duplicados, claves conflictivas, tenant incorrecto y evolución de esquema. La cola offline del navegador es distinta del outbox del servidor.
- Implementa Meta/Instagram sólo detrás de un adaptador. El modelo lógico contempla `integration_connections` (Tenant/local opcional, proveedor, ID de cuenta externa, scopes, estado, fechas y `token_secret_ref`), `social_assets` (conexión, ID externo, tipo, permalink, metadatos permitidos, publicación/expiración y estado de sync) y `event_social_links` (evento, asset opcional, permalink externo, tipo y creador). La clave de activo es conexión + ID externo; todas las relaciones validan tenant.
- Usa OAuth y permisos mínimos; almacena tokens en el gestor de secretos aprobado, maneja expiración/revocación/rate limits y nunca hagas scraping. Mantén imágenes duraderas en almacenamiento BJresto y no dependas de una URL de medio que pueda expirar.
- Mantén imágenes duraderas en almacenamiento BJresto. Las Stories son temporales y necesitan fallback propio para la Landing. Separar la publicación orgánica de la compra/gestión de anuncios Meta/Google; esta última requiere backlog y permisos propios.
- Gate de salida: alta de Tenant/local por configuración sin código por marca, pruebas cross-tenant, contratos e idempotencia del outbox, y Landing operativa cuando Meta no responde o una Story expira. No declarar integración real disponible sin scopes y aprobaciones vigentes.

### Motor de fidelización: contratos y plantillas reusables

- Antes de diseñar o implementar, lee `docs/PLAN-ESCALAMIENTO-MODULAR.md` y vuelve a inspeccionar migraciones, RPC, consumidores, reglas RLS y esquema vivo autorizado. El modelo siguiente es una **plantilla conceptual**, no DDL ni una promesa de que los eventos/tablas ya existan. Ajusta nombres y campos al contrato confirmado; usa Zod para validar payloads en runtime además de los tipos TS.
- Mantén ownership: clientes/consentimiento pertenecen al dominio de clientes; compras y pagos, al productor de pedidos/caja; reglas, cuentas de fidelización, ledger y canjes, al motor de fidelización. No leer tablas privadas de otro servicio. `tenantId`/`sucursalId` del browser no autorizan: derivar scope y actor desde la sesión/RPC canónica en servidor.
- No fusiones historiales de sucursales ni tenants por teléfono/email/nombre. La cuenta compartida por sucursales requiere programa tenant-wide y vínculo explícito de identidad verificada. No propagues contacto, nombre, items completos, notas, tokens ni secretos en eventos/logs.
- Reutiliza `pos_command_outbox` y su worker; no crees otra cola. Evento de negocio + fila outbox deben persistirse en la misma transacción. El consumidor asume entrega al menos una vez y hace efecto idempotente con inbox durable. Nunca prometas “exactly once”.
- La frontera legado comprobada de `pos_cliente_canjear(uuid,text)` y el evento canónico `commerce.order.paid` schema v1 están definidos en `docs/PLAN-ESCALAMIENTO-MODULAR.md`. El RPC sólo tiene el contrato observable por su caller (sin idempotency key ni vínculo de pago); no cambiarlo in-place ni usarlo para el ledger. El evento es una especificación, no una integración existente: `pos_checkout` aún no lo encola, no hay vínculo cliente-pago y el worker actual no lo consume. Verificar primero cuerpo/grants del RPC en QA autorizado y corregir idempotencia de pago por scope/payload y deduplicación del outbox antes de cablear.
- Plantilla de contratos de dominio (renombra sólo después de comprobar las convenciones existentes):

```ts
type UUID = string;
type IsoDateTime = string;
type IdempotencyKey = string;

export interface VerifiedTenantScope {
  readonly tenantId: UUID;
  readonly sucursalId: UUID;
  readonly actorId: UUID;
}

export interface EventEnvelope<TType extends string, TPayload> {
  readonly eventId: UUID;
  readonly eventType: TType;
  readonly schemaVersion: number;
  readonly occurredAt: IsoDateTime;
  readonly tenantId: UUID;
  readonly branchId: UUID | null;
  readonly aggregate: { readonly type: string; readonly id: UUID };
  readonly idempotencyKey: IdempotencyKey;
  readonly correlationId: UUID;
  readonly causationId: UUID | null;
  readonly payload: TPayload;
}

/** Payload de commerce.order.paid v1; orderId se transporta en aggregate.id. */
export interface PaidOrderFacts {
  readonly paymentId: UUID;
  readonly customerId: UUID | null;
  readonly currency: "CLP";
  /** Enteros en pesos CLP; charged incluye propina. */
  readonly chargedTotalMinor: number;
  /** Subtotal de líneas activas + modificadores - descuento; excluye propina. */
  readonly netItemsAmountMinor: number;
  readonly tipAmountMinor: number;
  readonly discountAmountMinor: number;
}

export interface LoyaltyAccount {
  readonly id: UUID;
  readonly tenantId: UUID;
  readonly customerId: UUID;
  readonly programId: UUID;
  readonly status: "active" | "paused" | "closed";
}

export interface LoyaltyRuleSnapshot {
  readonly programId: UUID;
  readonly version: number;
  readonly unit: "stamp" | "point";
  readonly effectiveAt: IsoDateTime;
  readonly ruleCode: string;
}

export type LedgerEntryKind =
  | "earn"
  | "redeem"
  | "expire"
  | "adjustment"
  | "reversal"
  | "opening_balance"
  | "redemption_reserve"
  | "redemption_capture"
  | "redemption_release";

export interface LoyaltyLedgerEntry {
  readonly id: UUID;
  readonly tenantId: UUID;
  readonly accountId: UUID;
  readonly branchId: UUID | null;
  readonly kind: LedgerEntryKind;
  /** Cambio en puntos/sellos disponibles; positivo acredita y negativo debita. */
  readonly delta: number;
  /** Cambio en unidades reservadas; no se confunde con el saldo disponible. */
  readonly reservedDelta: number;
  readonly sourceEventId: UUID | null;
  readonly idempotencyKey: IdempotencyKey;
  readonly rule: LoyaltyRuleSnapshot | null;
  readonly reversesEntryId: UUID | null;
  readonly expiresAt: IsoDateTime | null;
  readonly occurredAt: IsoDateTime;
}

export interface RewardDefinition {
  readonly id: UUID;
  readonly tenantId: UUID;
  readonly version: number;
  readonly cost: number;
  readonly unit: "stamp" | "point";
  readonly eligibleBranchIds: readonly UUID[];
  readonly active: boolean;
}

export interface RewardRedemption {
  readonly id: UUID;
  readonly tenantId: UUID;
  readonly accountId: UUID;
  readonly rewardId: UUID;
  readonly rewardVersion: number;
  readonly status: "reserved" | "issued" | "consumed" | "cancelled" | "expired";
  readonly idempotencyKey: IdempotencyKey;
  readonly expiresAt: IsoDateTime | null;
}
```

- Los IDs anteriores son aliases de ejemplo: al implementar, importar branded IDs/contracts canónicos del repo si existen. No usar `number` para dinero sin fijar unidad; en `commerce.order.paid` v1 los importes `*Minor` son enteros en pesos CLP (sin centavos), y `netItemsAmountMinor` lo calcula el servicio dueño del cobro. Validar importes como enteros seguros no negativos. Puntos/sellos deben ser enteros y cada asiento debe identificar programa/unidad.
- Plantilla de puertos/aplicación. `transaction` representa la frontera transaccional del adaptador server-side, no una transacción distribuida entre servicios:

```ts
export interface LoyaltyTransaction {
  claimInboxOnce(input: {
    tenantId: UUID;
    consumer: string;
    eventId: UUID;
    idempotencyKey: IdempotencyKey;
  }): Promise<"claimed" | "duplicate">;
  appendLedgerOnce(entry: LoyaltyLedgerEntry): Promise<"inserted" | "duplicate">;
  refreshBalanceProjection(accountId: UUID): Promise<void>;
  enqueueDomainEvent<T extends string, P>(event: EventEnvelope<T, P>): Promise<void>;
}

export interface LoyaltyUnitOfWork {
  transaction<T>(work: (tx: LoyaltyTransaction) => Promise<T>): Promise<T>;
}

export interface LoyaltyPolicy {
  evaluatePaidOrder(input: {
    account: LoyaltyAccount;
    facts: PaidOrderFacts;
    rule: LoyaltyRuleSnapshot;
    scope: VerifiedTenantScope;
  }): Promise<{ accountId: UUID; delta: number; reasonCode: string } | null>;
}

export interface LoyaltyPaidOrderHandler {
  handle(event: EventEnvelope<"commerce.order.paid", PaidOrderFacts>): Promise<void>;
}
```

- Esqueleto de procesamiento idempotente: validar versión y envelope antes de escribir; dentro de una única transacción de fidelización reclamar inbox, resolver cuenta/regla tenant-scoped, insertar ledger con clave estable, actualizar proyección y encolar salida. Si `claimInboxOnce` devuelve `duplicate`, no recalcular ni emitir otro efecto. Reutilizar los puertos existentes del proyecto, no copiar estas firmas sin adaptar:

```ts
async function handlePaidOrder(
  event: EventEnvelope<"commerce.order.paid", PaidOrderFacts>,
  uow: LoyaltyUnitOfWork,
  policy: LoyaltyPolicy,
): Promise<void> {
  assertSupportedEventVersion(event.eventType, event.schemaVersion);
  assertValidPaidOrderFacts(event.payload);

  await uow.transaction(async (tx) => {
    const claim = await tx.claimInboxOnce({
      tenantId: event.tenantId,
      consumer: "loyalty-paid-order-v1",
      eventId: event.eventId,
      idempotencyKey: event.idempotencyKey,
    });
    if (claim === "duplicate") return;

    const decision = await evaluateTenantScopedPolicy(event, policy);
    if (!decision) return;

    const result = await tx.appendLedgerOnce(toLedgerEntry(event, decision));
    if (result === "inserted") {
      await tx.refreshBalanceProjection(decision.accountId);
      await tx.enqueueDomainEvent(toPointsEarnedEvent(event, decision));
    }
  });
}
```

- `assertSupportedEventVersion`, `assertValidPaidOrderFacts`, `evaluateTenantScopedPolicy`, `toLedgerEntry` y `toPointsEarnedEvent` son placeholders explícitos: reemplázalos con validadores Zod y casos de uso del motor. El repositorio debe hacer cumplir también una clave única de inbox por consumidor/evento y una clave única de ledger por operación de negocio; define índices/filtros exactos en ADR según los datos reales. Una clave repetida con payload diferente es conflicto de integridad, no una repetición válida.
- Reglas publicadas son snapshots inmutables/versionados; publicar cambios crea versión nueva. No evalúes `eval`, SQL libre ni código arbitrario del Tenant. Reversas, devoluciones parciales, expiración y ajustes agregan nuevos asientos compensatorios; no mutan/eliminan entradas históricas. Determina la política de saldo negativo antes de habilitar canjes.
- Migración legado: `pos_cliente_visita`/sellos, beneficios otorgados, descuentos, `ecosistema_tokens` y `pos_cliente_canjear` requieren reconciliación y adaptación gradual. No conviertas valores entre programas sin equivalencia aprobada; no hagas doble escritura activa. Inspecciona la firma/cuerpo viva del RPC de canje antes de retirarlo. Mantén un único escritor por Tenant/sucursal durante el corte y usa modo sombra sólo de lectura/comparación.
- Seguridad del portal: sustituye progresivamente la consulta de tarjeta por teléfono por OTP o magic link de corta duración, con rate limit y respuesta que no revele existencia del cliente. No exponer historial/saldo detallado a una sesión anónima. Mantén consentimientos por finalidad y solicitudes de privacidad en el ownership del perfil.
- Gate mínimo de pruebas: evento repetido y clave conflictiva; caída tras commit; venta sin cliente/consentimiento; reversa total/parcial; doble canje concurrente; expiración/replay; versión no soportada; sucursal no elegible; A→B tardío; Tenant A intentando leer/modificar cliente, cuenta, recompensa o código de Tenant B; token vencido/reutilizado; rol sin capacidad. Añade pruebas de idempotencia tanto al repositorio como al handler, no sólo mocks de UI.
- Núcleo local disponible: `src/modules/fidelidad/ledger.ts` contiene planificadores puros para reserva/captura/liberación del canje, lease de checkout, reversas parciales y cálculo de saldo; `src/modules/fidelidad/ledger.test.ts` prueba sus invariantes. Es lógica de dominio, no persistencia ni autorización. No la conectes directamente desde UI a una mutación; implementar primero un adaptador transaccional que derive scope/actor en servidor, haga lock/dedup persistente, inserte ledger + proyección + outbox atómicamente y gestione códigos con vault aprobado. No afirmar que el checkout o las devoluciones ya están integrados.

#### Secuencias de canje, reversa y auditoría

Los diagramas son plantillas de implementación. Antes de usarlos, alinear estados/eventos con los contratos vivos de checkout y fidelización. Todas las mutaciones se autentican y revalidan en servidor; los límites transaccionales locales son explícitos. Entre servicios, coordinar con eventos y saga, nunca asumir una transacción distribuida.

**1. Reclamo, reserva temporal y consumo durante checkout**

El cliente reclama una recompensa con clave idempotente. El servicio reserva unidades del saldo en una transacción, crea un código opaco de un solo uso y registra el ledger. En caja, una reserva con lease impide doble uso; el pago confirmado captura la reserva, mientras un checkout fallido libera el lease y la expiración/cancelación libera puntos con un asiento compensatorio.

```mermaid
sequenceDiagram
  autonumber
  actor Cliente
  participant Portal as Portal cliente
  participant Auth as Auth y consentimiento
  participant API as Loyalty API
  participant DB as DB de fidelización
  participant POS as Checkout servidor
  participant Outbox as Outbox existente
  participant Worker as Worker/consumidor

  Cliente->>Portal: Reclamar recompensa + idempotencyKey
  Portal->>API: POST /redemptions (sesión, rewardId, key)
  API->>Auth: Verificar identidad, consentimiento y tenant
  Auth-->>API: customerId + scope verificado
  API->>DB: Iniciar transacción, validar payload y registrar intento idempotente
  DB->>DB: Bloquear cuenta/programa/recompensa y validar vigencia, saldo y límites
  alt Misma clave y mismo payload
    DB-->>API: Devolver la redención ya creada
  else Clave repetida con payload distinto
    DB-->>API: IDEMPOTENCY_CONFLICT, sin cambios
  else Saldo o elegibilidad insuficientes
    DB-->>API: INSUFFICIENT_BALANCE o REWARD_UNAVAILABLE
  else Reclamo válido
    DB->>DB: INSERT redemption status=reserved + hash y ciphertext temporal del código
    DB->>DB: INSERT ledger redemption_reserve (delta=-cost, reservedDelta=+cost)
    DB->>DB: Actualizar proyección y encolar loyalty.redemption.reserved
    DB-->>API: COMMIT y entregar código una sola vez
  end
  API-->>Portal: Código opaco + resumen mínimo de recompensa
  Portal-->>Cliente: Mostrar código sin guardar secreto reusable en logs

  Cliente->>POS: Presentar código en checkout
  POS->>API: Reservar uso (hash, orderId, branchId, idempotencyKey)
  API->>Auth: Validar servicio/actor y scope de la sucursal
  Auth-->>API: Scope autorizado
  API->>DB: Bloquear redención y validar tenant, sucursal, estado y expiración
  alt Código inválido, vencido o ya consumido
    DB-->>POS: TOKEN_INVALID o TOKEN_ALREADY_USED, no continuar cobro
  else Redención válida
    DB->>DB: reserved -> issued y asociar orderId y lease de checkout
    DB-->>POS: reservationId + snapshot firmado de beneficio
    POS->>POS: Recalcular precio/beneficio en servidor
    alt Checkout confirma pago
      POS->>Outbox: Commit pago + commerce.order.paid en la misma transacción
      Outbox-->>Worker: Entregar evento al menos una vez
      Worker->>API: Aplicar evento commerce.order.paid
      API->>DB: Inbox idempotente + lock redención
      DB->>DB: issued -> consumed y ledger redemption_capture (delta=0, reservedDelta=-cost)
      DB->>DB: Actualizar proyección y encolar loyalty.redemption.completed
      DB-->>Worker: Commit y ACK
    else Checkout no confirma pago
      POS->>API: Liberar lease con la misma clave lógica
      API->>DB: issued -> reserved y conservar puntos retenidos hasta cancelar/expirar
      DB-->>POS: Lease liberado sin captura de saldo
    end
  end

  Note over API,DB: Cancelar/expirar una redención aún no consumida agrega redemption_release (delta=+cost, reservedDelta=-cost) sin borrar el asiento de reserva.
```

Reglas para esta secuencia: persistir el hash del código para validación y, durante una ventana acotada de idempotencia, una copia cifrada recuperable con una clave gestionada (o un token derivable criptográficamente con rotación definida). Una repetición autenticada de la misma cuenta y clave puede reobtener el mismo código si la respuesta inicial se perdió; después de la ventana se purga el ciphertext y se conserva el hash. Nunca persistirlo en claro ni registrarlo en logs. El checkout usa una referencia y snapshot de recompensa validables por servidor, no un porcentaje o precio del navegador. Si el pago se confirmó pero el evento tarda, conservar la reserva, alertar por antigüedad y reconciliar por `orderId`; no liberar puntos sólo por timeout local.

**2. Reversa por devolución, anulación o ajuste del cobro**

La fuente de verdad de la reversa es el dominio que confirmó el pago/devolución. Fidelización nunca recalcula el importe leyendo tablas privadas de pedidos. Cada reembolso parcial tiene ID estable; el acumulado revertido no puede superar el otorgamiento original.

```mermaid
sequenceDiagram
  autonumber
  actor Operador
  participant Caja as Servicio de caja/pedidos
  participant Outbox as Outbox existente
  participant Worker as Worker/consumidor
  participant Loyalty as Loyalty service
  participant Inbox as Inbox de fidelización
  participant Ledger as Ledger + proyección
  participant Alertas as Observabilidad/DLQ

  Operador->>Caja: Solicitar devolución/anulación autorizada
  Caja->>Caja: Revalidar pago, monto, rol y estado y confirmar reversa
  Caja->>Outbox: Commit reversa + evento commerce.order.refunded/voided
  Note over Caja,Outbox: Incluir refundId, orderId, tenant/sucursal y monto elegible revertido sin PII
  Outbox-->>Worker: Entregar evento versionado
  Worker->>Loyalty: Enviar envelope + eventId + correlationId
  Loyalty->>Inbox: Validar schema/scope e intentar claim único
  alt Evento duplicado ya aplicado
    Inbox-->>Worker: ACK idempotente sin duplicar reversa
  else Tenant, versión o relación inválidos
    Inbox-->>Alertas: Rechazo de seguridad/contrato con datos sanitizados
    Alertas-->>Worker: DLQ sin mutar ledger ni saldo
  else Otorgamiento original todavía no está procesado
    Loyalty->>Alertas: Marcar ORIGIN_NOT_READY como transitorio
    Alertas-->>Worker: Reintentar con backoff sin completar inbox como aplicada
  else Reversa válida
    Loyalty->>Ledger: Bloquear cuenta y asiento earn original por orderId
    Ledger->>Ledger: Verificar límite de reversa acumulada y regla aplicada
    alt Reembolso parcial todavía dentro del límite
      Ledger->>Ledger: INSERT reversal negativo ligado al asiento original/refundId
      Ledger->>Ledger: Recalcular proyección y sumar al total ya revertido
      Ledger-->>Loyalty: Commit + secuencia actualizada
      Loyalty->>Outbox: Encolar loyalty.entry.reversed con causationId
      Loyalty-->>Worker: ACK aplicado
    else Reversa duplicada, excesiva o payload conflictivo
      Ledger-->>Alertas: REVERSAL_CONFLICT sin asiento adicional
      Alertas-->>Worker: DLQ/alarma para reconciliación humana
    end
  end

  Note over Loyalty,Ledger: Si los puntos ya se gastaron, aplicar la política publicada (saldo negativo, bloqueo o revisión) y nunca borrar canjes ni editar el earn original.
```

No aplicar una reversa sobre una cuenta distinta ni cruzar Tenant por un `orderId`. Para eventos fuera de orden, conservar la clave original y reintentar/deferir hasta que exista el asiento fuente; tras el límite de intentos, DLQ con causa y referencia mínima. El replay conserva `eventId` e `idempotencyKey` originales: añade sólo metadatos de intento/replay para trazabilidad. Los eventos de reembolso parcial usan `refundId` como clave de operación y validan que la suma de reversas no exceda el earn elegible inicial.

**3. Vistas operativas, consulta del ledger y corrección auditable**

| Vista                     | Puede mostrar                                                                                                                   | No debe permitir                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Portal cliente verificado | saldo disponible/reservado, recompensas vigentes, historial propio paginado, fechas y estados entendibles                       | buscar otros clientes, cambiar saldos, ver nombre/contacto de terceros o leer datos de otra sucursal sin vinculación válida |
| Caja / checkout           | elegibilidad y código del cliente actual, snapshot del beneficio, reserva/canje asociado a la orden                             | editar reglas/saldos, reutilizar código, escoger un `tenantId` del browser o aplicar descuento sin validar en servidor      |
| Administración del local  | reglas publicadas/versiones, canjes y agregados permitidos de su scope, ajustes autorizados con motivo                          | editar ledger histórico, operar fuera de sucursal/tenant, borrar evidencia o ver PII no necesaria                           |
| Auditoría del tenant      | ledger inmutable con cursor, tipo, delta, versión de regla, origen, actor, reversa y correlación; diferencias contra proyección | modificar entradas, consultar otros tenants o exponer códigos/tokens en claro                                               |
| Soporte de plataforma     | métricas y estados agregados; detalle individual sólo con permiso temporal, motivo y traza auditada                             | acceso persistente amplio a perfiles, canjes o consumo individual                                                           |

La vista de saldo es una proyección derivada y reconstruible; cada pantalla con historial consulta páginas ordenadas por `(occurredAt, id)` o cursor equivalente y scope validado en backend. Los códigos sensibles se muestran redactados salvo el instante autorizado de emisión. Una corrección manual siempre es un comando con capacidad, actor, motivo, referencia y clave idempotente que agrega `adjustment`; no es `UPDATE`/`DELETE` al ledger.

```mermaid
sequenceDiagram
  autonumber
  actor Auditor as Admin/Auditor autorizado
  participant UI as Consola de auditoría
  participant API as Loyalty API
  participant Auth as Policy/RLS
  participant DB as DB fidelización
  participant Ledger as Ledger append-only
  participant Projection as Proyección de saldo
  participant Outbox as Outbox existente

  Auditor->>UI: Abrir cuenta + filtro/cursor
  UI->>API: GET /accounts/{id}/ledger?cursor=...
  API->>Auth: Derivar tenant, sucursal y capability
  Auth-->>API: Scope verificado o denegación
  API->>DB: Consultar ledger por accountId + tenantId, paginado
  DB-->>API: Entradas inmutables + cursor + secuencia
  API-->>UI: Historial sanitizado + resumen de proyección

  opt Discrepancia de saldo detectada
    Auditor->>UI: Solicitar reconciliación (sin editar movimientos)
    UI->>API: POST /accounts/{id}/reconcile (requestId)
    API->>Auth: Verificar capability de auditoría y scope
    API->>Ledger: Leer entradas en orden estable hasta snapshot sequence
    Ledger-->>API: Ledger append-only
    API->>API: Recalcular available/reserved desde eventos de ledger
    API->>Projection: Comparar secuencia/hash y valor reconstruido
    alt Proyección coincide
      Projection-->>API: Sin reparación necesaria
      API-->>UI: Resultado de auditoría + correlationId
    else Proyección diverge
      API->>Projection: Reemplazar sólo proyección mediante CAS/version
      API->>Outbox: Emitir loyalty.projection.rebuilt + métricas
      API-->>UI: Proyección reconstruida y ledger intacto
    end
  end

  opt Ajuste manual aprobado
    Auditor->>UI: Enviar ajuste, motivo y idempotencyKey
    UI->>API: POST /accounts/{id}/adjustments
    API->>Auth: Verificar permiso, aprobación y tenant
    API->>DB: Iniciar transacción, bloquear cuenta y validar clave/motivo/límites
    DB->>Ledger: INSERT adjustment append-only (actor + referencia)
    DB->>Projection: Actualizar balance/version en la transacción
    DB->>Outbox: Encolar loyalty.balance.adjusted
    DB-->>API: COMMIT o rollback total
    API-->>UI: ID del asiento + secuencia/correlationId
  end
```

El recálculo de una proyección no crea ni corrige asientos del ledger. Captura una secuencia de corte, reconstruye con orden determinista, compara y publica con compare-and-swap para no sobrescribir escrituras concurrentes; si el ledger tiene referencias inválidas, detener la reparación automática y abrir incidente. Toda lectura administrativa es tenant-scoped, auditada y paginada; no enviar exportaciones sin límite.

#### Catálogo de errores, retry y recuperación

Todas las APIs devuelven errores estables y sanitizados con `code`, `message` legible, `retryable`, `correlationId` y `retryAfterSeconds` opcional. No exponer SQLSTATE, SQL, stack traces, códigos completos, PII ni detalles que permitan enumerar clientes. El cliente reintenta una operación sólo con la misma `idempotencyKey` y el mismo payload.

| Código/clase conceptual                                                                                 | Respuesta al llamador                                                | Política de ejecución                                                                                                                      |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `AUTH_REQUIRED`, `SCOPE_FORBIDDEN`, tenant/sucursal cruzados                                            | 401/403 genérico; registrar intento de seguridad                     | No reintentar automáticamente; jamás hacer fallback a otro scope                                                                           |
| `CONSENT_REQUIRED`, `REWARD_UNAVAILABLE`, `INSUFFICIENT_BALANCE`, `TOKEN_EXPIRED`, `TOKEN_ALREADY_USED` | 409/422 con mensaje de negocio seguro                                | No reintentar sin cambio del usuario/estado; no alterar ledger                                                                             |
| Misma `idempotencyKey` y mismo fingerprint                                                              | Respuesta original, mismo recurso/resultado                          | ACK idempotente; no repetir side effect                                                                                                    |
| `IDEMPOTENCY_CONFLICT` (misma clave, payload distinto)                                                  | 409 y correlation ID                                                 | Rechazar, alertar; no probar otra clave para ocultar el conflicto                                                                          |
| `EVENT_VERSION_UNSUPPORTED`, envelope malformado o firma inválida                                       | Rechazo de contrato; sin datos internos                              | DLQ/alarma; desplegar compatibilidad y replay controlado, no bucle de reintentos                                                           |
| `ORIGIN_NOT_READY` / evento fuera de orden                                                              | Sin confirmar procesamiento exitoso                                  | Reintento con backoff acotado; tras límite, DLQ pendiente de reconciliación                                                                |
| `REVERSAL_CONFLICT` o total acumulado mayor al earn original                                            | 409 interno de dominio; detener esa operación y abrir reconciliación | Sin auto-reversa adicional; bloquear nuevos canjes sólo si la política publicada lo define; revisar fuente y resolver con actor autorizado |
| Timeout, desconexión, `5xx`, deadlock/serialization                                                     | Mensaje temporal genérico + `retryAfterSeconds`                      | Reintento exponencial con jitter y mismo key; límite de intentos y DLQ                                                                     |
| Desfase entre ledger y proyección                                                                       | No modificar ledger ni aceptar un saldo cacheado como evidencia      | Reconstrucción desde ledger con secuencia/CAS; alerta y auditoría                                                                          |
| Outbox atascado, consumer sin ACK o lease vencido                                                       | Estado pendiente visible para operación                              | Reclaim seguro por worker; inbox deduplica; no publicar cola paralela                                                                      |

Formato orientativo para contratos runtime (adaptar a `src/contracts` y respuestas API canónicas):

```ts
export interface LoyaltyApiError {
  readonly code: string;
  readonly message: string;
  readonly retryable: boolean;
  readonly correlationId: string;
  readonly retryAfterSeconds?: number;
}
```

- Fallo antes de commit: rollback de la transacción completa; no emitir evento de salida ni afirmar canje aplicado.
- Timeout después de commit y respuesta perdida: repetir con la misma clave y devolver el recurso ya persistido; nunca generar un segundo código o débito.
- Caída después del commit del ledger y antes del ACK: reentrega normal; inbox/outbox + constraints idempotentes detectan el evento ya aplicado y confirman sin nuevo asiento.
- Fallo de proveedor/notificación tras canje confirmado: no revertir puntos por una notificación fallida; reintentar la notificación o dejarla en DLQ sin repetir el canje.
- Error permanente de payload, versión o aislamiento: no reintentar a ciegas; aislar en DLQ, alertar con `eventId`/tenant pseudonimizado y corregir el productor/consumidor antes de replay.
- Replay manual: exigir operador/capacidad/motivo; conservar `eventId`, `idempotencyKey` y payload original; registrar `replayAttemptId`, actor, fecha y resultado en auditoría; limitar tamaño/alcance y no incluir datos personales en el reporte.
- Reconciliación periódica: cotejar outbox, inbox, redenciones `issued` antiguas, reservas vencidas y proyecciones contra el ledger; alertar antes de liberar reservas ambiguas. Cada reparación es idempotente y produce evidencia.

## Identidad por ruta, favicon y previews sociales

- Cada URL pública compartible debe representar la identidad correcta de su ruta y, cuando corresponda, del restaurante/sucursal: título, descripción, `og:title`, `og:description`, `og:url`, `og:site_name`, `og:image`, `og:image:alt`, `twitter:title`, `twitter:description`, `twitter:image`, canonical, favicon, Apple touch icon y manifest. No heredes por accidente el logo o la imagen del producto BJresto ni la identidad de otra marca.
- Regla obligatoria al crear o modificar un tenant/sucursal: nunca agregues condiciones por slug (incluido BDM), assets de una marca en un renderer compartido ni imágenes de platos/cócteles como logo, favicon, OG o Twitter preview. Todas esas superficies deben derivarse del `logo_url` público de la sucursal mediante el contrato común; si falta, usa sólo el fallback neutral y nunca la identidad de otra sucursal.
- En rutas dinámicas de restaurantes/cartas/QR (incluidas `/restaurante/$sucursal`, `/carta/$sucursal` y aliases como `/c/$sucursal`), resuelve la identidad desde datos públicos confiables de esa sucursal en servidor/SSR. El slug sirve para seleccionar el recurso, no para inventar el nombre o la marca. Una ruta pública de tenant no debe compartir el preview genérico de BJresto si existe identidad de marca configurada.
- Esta resolución debe funcionar automáticamente para toda sucursal nueva, sin agregar un `if` por slug: carga nombre de restaurante/sucursal, logo, color y textos públicos configurables desde el RPC/API público vigente en el loader SSR; usa el mismo contrato para landing, carta, alias QR, favicon, Apple touch icon y manifest. Antes de agregar campos, verifica el contrato real de la API/migración y cubre alta de una sucursal de QA sin código específico para su slug.
- Para branding público usa sólo el RPC allowlisted `saas_sucursales_publicas` (o un endpoint público explícitamente diseñado para metadata); no consultes directamente tablas SaaS restringidas ni uses `service_role`. Valida el slug, filtra coincidencia exacta, proyecta sólo campos públicos necesarios, valida/normaliza URLs HTTPS y aplica fallback neutral si faltan datos o falla la consulta; un fallo nunca debe cambiar a la marca de otro tenant ni inventar identidad desde el slug.
- Mantén la metadata disponible en el HTML inicial mediante el loader SSR; los mismos datos públicos deben alimentar favicon, imagen social y manifest por sucursal. Agrega pruebas unitarias para mapping, slug/URL inválidos, fallback y alias canónico, y verifica la respuesta HTML cruda de al menos una sucursal existente y otra de QA. No declares escalable una solución que sólo funciona para BDM u otra sucursal hardcodeada.
- Usa el logo oficial de la marca para favicon e imágenes de preview cuando esa sea la identidad solicitada/configurada; no sustituyas el logo por una foto de producto, plato, vaso o cóctel salvo que el propietario haya elegido explícitamente esa imagen como portada social. Si no existe logo válido, usa un fallback neutral y pertinente, nunca una imagen arbitraria de otro tenant.
- Mantén Open Graph y Twitter coherentes entre sí y con el favicon/manifest de la misma ruta. Las imágenes sociales deben ser públicas, absolutas, estables, responder con tipo de contenido correcto y tener texto alternativo que identifique la marca/imagen; los canonical y `og:url` deben corresponder a la URL pública canónica, sin parámetros efímeros de mesa/QR.
- Los metadatos de preview deben estar en el HTML inicial servido para la URL exacta; no los agregues sólo con `useEffect` ni dependas de que un bot ejecute JavaScript. Para rutas dinámicas, cubre carga fallida y sucursal inexistente sin filtrar datos privados ni devolver la identidad de otra sucursal.
- Antes de cerrar cambios de branding/metadata, inspecciona la respuesta HTTP cruda (no sólo el DOM del navegador) de la landing, carta y alias aplicables; verifica estado, title, canonical, OG, Twitter, favicon, manifest y que cada URL de imagen responda 200. Incluye al menos una sucursal personalizada y una sin logo en pruebas/verificación. Tras publicar, considera el caché independiente de WhatsApp/Facebook/X y vuelve a solicitar la actualización del preview si el HTML nuevo ya es correcto.
