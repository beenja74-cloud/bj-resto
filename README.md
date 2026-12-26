# BJresto · SaaS multi-tenant para restaurantes

BJresto es una plataforma SaaS para restaurantes, cafés, bares y negocios gastronómicos con una o más sucursales. Una única base de código atiende múltiples tenants y sucursales, con aislamiento de datos, permisos y operaciones mediante PostgreSQL/Supabase, RLS y funciones protegidas.

La unidad de operación es la **sucursal**. Carta, branding, mesas, autoservicio, cocina, personal, pedidos, caja, pagos, propinas, clientes, inventario, auditoría, impresoras y configuración operativa deben validarse con `tenant_id` y `sucursal_id`.

## Documentación canónica

| Documento                                                                        | Propósito                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [`docs/ARQUITECTURA-SAAS.md`](docs/ARQUITECTURA-SAAS.md)                         | Arquitectura vigente, capas, aislamiento y contratos técnicos            |
| [`docs/MAPA-CONTEXTO-PROGRESO-APP.md`](docs/MAPA-CONTEXTO-PROGRESO-APP.md)       | Módulos, rutas, flujos SaaS y progreso/pendientes fechado                |
| [`docs/IDENTIDAD-PUBLICA-SUCURSALES.md`](docs/IDENTIDAD-PUBLICA-SUCURSALES.md)   | Identidad pública, previews sociales y manifest por sucursal             |
| [`docs/OPERACION-HOSTING-20-CLIENTES.md`](docs/OPERACION-HOSTING-20-CLIENTES.md) | Hosting, Sentry y crecimiento hasta los primeros 20 clientes             |
| [`docs/INDICE-DOCUMENTACION.md`](docs/INDICE-DOCUMENTACION.md)                   | Índice de documentos vigentes y archivados                               |
| [`docs/PLAN-ESCALAMIENTO-MODULAR.md`](docs/PLAN-ESCALAMIENTO-MODULAR.md)         | Plan de escalamiento modular: fases, evidencia y avance por módulo/motor |
| [`ONBOARDING-DESARROLLADOR.md`](ONBOARDING-DESARROLLADOR.md)                     | Incorporación y validaciones de desarrollo                               |
| [`PLATFORM-ROLES.md`](PLATFORM-ROLES.md)                                         | Roles y permisos                                                         |
| [`roadmap.md`](roadmap.md)                                                       | Roadmap técnico y comercial                                              |
| [`supabase/README.md`](supabase/README.md)                                       | Migraciones, seeds y operación de base de datos                          |
| [`ARCHIVO/README.md`](ARCHIVO/README.md)                                         | Política de archivo histórico no operativo                               |

## Fuentes y clasificación

| Ruta                              | Estado    | Uso                                                       |
| --------------------------------- | --------- | --------------------------------------------------------- |
| `src/`                            | Vigente   | Aplicación web y lógica de dominio                        |
| `supabase/migrations/`            | Canónica  | Única historia incremental aplicable a una base existente |
| `supabase/functions/`             | Vigente   | Automatizaciones y workers remotos                        |
| `supabase/seeds/demo/`            | Fixture   | Datos ficticios para QA y staging                         |
| `scripts/`                        | Vigente   | Validadores y E2E reproducibles                           |
| `ARCHIVO/`                        | Histórico | Reportes, entregas y material sustituido; no se ejecuta   |
| `dist/`, `.output/`, `.wrangler/` | Generado  | Artefactos locales; no son fuente                         |

## Avance del escalamiento modular por módulo y motor

Instantánea al 26-12-2026 (porcentajes de modularización sin cambio; el pie de pedido ahora muestra las líneas de la mesa y reserva el espacio dinámico de la carta). Estos porcentajes miden **código local con tests**, no avance de producción: ningún motor se declara cerrado sin E2E en staging, RLS negativo y paridad verificada. La fuente canónica, con evidencia y bloqueos por entrega, es [`docs/PLAN-ESCALAMIENTO-MODULAR.md`](docs/PLAN-ESCALAMIENTO-MODULAR.md); al avanzar una fase hay que actualizar ambas tablas en el mismo cambio.

**Avance global de código: ~75 %**

| Módulo / motor                      | Avance | Estado resumido                                                                                                                                                                                                                                                           |
| ----------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plataforma SaaS / kernel            | 63 %   | Contratos de identidad/capacidades, puertos, fronteras ESLint por motor, `usePosSync`, prohibición lint de `usePos` en pantallas y bus de eventos de dominio (`src/contracts/events.ts` + `src/platform/events/bus.ts`: Zod, dedupe por `eventId`, aislamiento de fallos) |
| Garzonaje / salón                   | 80 %   | `useGarzonaje` en salón, `app.mesas` y `AppShell`; `/pedido/$tableId` lista productos en el pie fijo y reserva espacio dinámico al menú; falta paridad E2E                                                                                                                                                         |
| Pedidos                             | 50 %   | `kitchen_tickets.lines` conserva el vínculo dual; la anulación incluye `clientKey`/`queuedOffline`. Falta consumidor y transporte durable                                                                                                                                 |
| Cocina                              | 65 %   | `useCocina` en sus pantallas; ya no toca stock: publica `cocina.comanda_entregada`; todas las escrituras (envío, entrega, prioridad) vía `cocina-service`                                                                                                                 |
| Carta / catálogo                    | 65 %   | Todas las escrituras vía `carta-service` (precios validados, reversión optimista, importar/vaciar); al agotar un producto avisa qué mesas lo tienen sin enviar                                                                                                            |
| Inventario                          | 55 %   | `useInventario` + `useProveedores`; consumidor propio de `cocina.comanda_entregada` (descuento por receta con guarda A→B); falta RPC atómico de ajuste en staging                                                                                                         |
| Administración                      | 30 %   | Fachada `useAdministracion`; `src/lib/saas.ts` separado en 7 dominios (`src/lib/saas/*`) con barrel probado; falta servicios por dominio en paneles y kernel de capacidades                                                                                               |
| Caja / finanzas                     | 25 %   | Fachada `useCaja` y consumidores de caja/pagos migrados (slice de dinero intacto); faltan SQL/staging verificados                                                                                                                                                         |
| Offline / coordinador (transversal) | 90 %   | Coordinador único de la cola real y lease Web Locks; falta E2E dos pestañas/dispositivos en staging                                                                                                                                                                       |

Por fase: Fase 0 Inventario 100 % · Fase 1 Fronteras 92 % · Fase 2 UI por motor 85 % · Fase 3 Offline 90 % · Fase 4 Garzonaje 80 % · Fase 5 Pedidos/carta/inventario 60 % · Fase 6 Administración 20 % · Fase 7 Caja/pagos 25 % (solo fachada UI) · Fase 8 Servicios independientes y escalamiento horizontal 10 %.

**QR de clientes POS (26-12-2026):** el panel tiene flujo local cámara → lectura → búsqueda por teléfono/correo → confirmación de una ficha existente en la sucursal activa, manejo de errores sanitizados y descarte de búsquedas tardías al cambiar de sucursal. No crea ni fusiona identidades; los perfiles nuevos se vinculan por el portal autenticado. Cámara real, backend/RLS y staging siguen pendientes de validación externa.

## Modelo de acceso

El equipo de plataforma administra el ámbito autorizado. El administrador del tenant gestiona sus restaurantes y sucursales. El encargado opera piso y caja según la configuración de la sucursal. El garzón sólo ve sus mesas, pedidos y propinas permitidas. Cocina sólo ve la operación necesaria para preparar y despachar pedidos.

El efectivo exige una jornada abierta de la misma sucursal. Los pagos con propina exigen una atribución válida y consistente con la mesa y el pedido. El autoservicio no concede acceso a otras mesas ni elimina las validaciones de cobro.

## Matriz de roles, vistas y permisos

Esta matriz es el contrato de producto para cambios de UI, RPC y base de datos. Las vistas asignadas a una persona pueden **reducir**, pero nunca ampliar, el techo de su rol. Ocultar un botón no es una autorización: cada lectura y mutación debe seguir protegida por sesión, tenant, sucursal y política de servidor.

| Rol y ámbito                                                           | Vistas que corresponden                                                                                                                                                                   | Permisos esperados                                                                                                                                              | Límites obligatorios                                                                                                                                                                                                           |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Equipo SaaS** (`superadmin` / `admin SaaS` / `devteam`) · plataforma | `/equipo` (y `/saas`, que redirige al panel); herramientas de tenants, sucursales, planes, soporte y auditoría. Sin POS global por defecto.                                               | Administrar la plataforma y prestar soporte con sucursal seleccionada, motivo y auditoría.                                                                      | No convertir una sesión global en una escritura sin contexto de sucursal. No cruzar, combinar ni reasignar filas de tenants distintos. `devteam` es identidad de plataforma, no rol POS.                                       |
| **Jefe de sucursal** (`admin` POS) · un tenant/sucursal                | Todas las vistas POS autorizadas por el plan: mesas, caja, cocina, inventario, menú/carta, propinas, premios, cortes, dashboard, finanzas de sucursal, impresoras y logs; panel `/admin`. | Administrar personal y permisos locales, catálogo/precios, caja de la sucursal, inventario, salón y reportes de esa sucursal. Puede intervenir todas sus mesas. | `admin` en POS significa jefe de sucursal; no es superadmin ni habilita otras sucursales/tenants. Las acciones críticas siguen requiriendo validación del servidor.                                                            |
| **Encargado** (`encargado`) · turno                                    | Mesas, caja, cocina, inventario, carta, propinas, premios, cortes y dashboard.                                                                                                            | Operación de piso, caja completa y arqueo, anulaciones, descuentos autorizados e inventario.                                                                    | No gestiona equipo, precios/menú, finanzas de sucursal, impresoras ni logs por defecto. Es un rol operativo separado; no elevarlo automáticamente a jefe.                                                                      |
| **Garzón** (`garzon`) · mesas propias                                  | Mesas, caja propia, carta, propinas propias y premios.                                                                                                                                    | Tomar pedidos, seguir su estado, corregir antes de enviar y cobrar sólo mesas asignadas a él o sin asignación, según el flujo autorizado.                       | No caja general/cierre de turno, mesas de otro garzón, edición de precios, equipo, finanzas, inventario editable ni logs. Una línea enviada no se borra/cambia sin el flujo de anulación o ajuste auditado.                    |
| **Cocina / barra** (`cocina`) · estación                               | KDS filtrado por estación. Inventario sólo lectura, si la tarea lo necesita.                                                                                                              | Consultar comandas de su estación y avanzar su estado de preparación/entrega.                                                                                   | Sin pedidos/cobros, caja, modificación de precios, anulaciones, gestión de mesas, equipo, finanzas ni cambios de stock. Cocina y barra son estaciones; no deben implicar acceso a la otra si la operación requiere separación. |

**Ámbitos que no se deben confundir.** El equipo puede agrupar a `superadmin` y `devteam` como el mismo nivel de plataforma, pero `admin` en el código POS es el jefe de una sucursal. Una misma persona puede ejercer ambos trabajos sólo en contextos separados; no se deben unificar `PlatformRole` y `AppRole` ni convertir el permiso local en acceso global. El jefe de sucursal administra sólo el tenant/sucursales a los que fue asignado.

**Contrato del salón y borrados.** `mesas_crear` no equivale a `mesas_eliminar` ni a `mesas_todas`. No autorices el borrado basándote sólo en que el botón se muestra: la RPC `pos_mesa_eliminar` valida el ámbito en servidor y debe ser la autoridad final. No se elimina una mesa con un pedido `abierta`; primero hay que completar el cobro o anulación aprobada. Una violación `23503` puede representar esta regla de negocio y no necesariamente una fila obsoleta: traduce el mensaje concreto (“mesa con pedido abierto”) antes de mostrar el error genérico de clave foránea. Nunca se debe relajar la regla ni borrar en cascada un pedido/pago para hacer desaparecer el aviso.

**Estado que el agente debe contrastar antes de tocar permisos.** El código separa `PlatformRole` (`superadmin`, `dueno`, `operador`) de `AppRole` (`admin`, `encargado`, `garzon`, `cocina`); `devteam` se resuelve como identidad/lista de plataforma, no como rol POS. `admin` en `AppRole` sigue siendo jefe de sucursal. `normalizeRole()` actualmente convierte roles desconocidos en `garzon`: no copiar ese fallback a nuevas funciones y, al endurecerlo, denegar alias no reconocidos con pruebas. La capacidad `mesas_crear` aparece hoy para los cuatro roles operativos; no concede `mesas_todas` ni autoriza borrar. La eliminación pasa por `pos_mesa_eliminar` y `pos_puede_editar_salon()` en servidor. Si una propuesta cambia estas reglas, actualizar en el mismo cambio `src/lib/access.ts`, pruebas, RPC/RLS, `AGENTS.md`, `PLATFORM-ROLES.md` y esta matriz.

## Integraciones y seguridad

La plataforma integra Supabase Auth, PostgreSQL/RLS, Storage, carta pública, sesiones POS, caja, conciliación financiera, autoservicio, impresoras, terminales de pago, outbox y automatizaciones. El navegador no es la autoridad final: la autorización real se deriva y valida server-side.

Las claves `service_role`, contraseñas, PIN, tokens y datos personales no se versionan. Los entornos de desarrollo, staging y producción deben mantener secretos, datos y proyectos separados. Las pruebas destructivas sólo se ejecutan sobre fixtures o registros QA autorizados.

## Desarrollo local

```sh
pnpm install
pnpm dev --host 0.0.0.0 --port 8081
pnpm test
pnpm check
pnpm lint
pnpm build
node scripts/verify-supabase-layout.mjs
node scripts/verify-security-contract.mjs
node scripts/verify-phase3-contract.mjs
```

El servidor de desarrollo en 8081 es el smoke test recomendado para esta configuración. El build genera `.output`; el comando `pnpm preview` del preset actual puede requerir una adaptación antes de usarse como preview SSR.

## Salud y keep-alive de Supabase

`GET /api/health` comprueba que la aplicación responde, que Supabase Auth está disponible y que PostgreSQL ejecuta la RPC de sólo lectura `healthcheck()`. No inserta datos, no devuelve información de negocio y nunca usa `service_role`.

Mientras `RESTO-SAAS` permanezca en el plan Free, `.github/workflows/supabase-keep-alive.yml` ejecuta una lectura real de PostgreSQL y una comprobación de Auth cada cuatro días (`workflow_dispatch` permite probarlo manualmente). Si la app está desplegada, configura también `APP_HEALTH_URL` apuntando a `https://tu-dominio/api/health`.

Configura estos **GitHub Actions Secrets**:

- `SUPABASE_URL`: URL del proyecto.
- `SUPABASE_ANON_KEY`: clave publicable, nunca `service_role`.
- `APP_HEALTH_URL`: opcional hasta publicar la aplicación.

Este workflow es una medida temporal para evitar la pausa por inactividad del plan Free. Retíralo cuando el proyecto pase a Supabase Pro o cuando el uso real de clientes genere actividad suficiente, manteniendo igualmente `/api/health` para monitorización.

## Evolución de base de datos

Para cualquier cambio de tabla, función, índice, trigger, RLS o grant se crea una migración nueva en `supabase/migrations/`. No se editan ni reordenan migraciones aplicadas. Antes de promover cambios se validan aislamiento entre dos tenants, caja, pagos, propinas, autoservicio, inventario, roles y reintentos offline.

### Lista obligatoria para agentes (IA o humanos)

Antes de implementar un cambio de datos o permisos:

1. **Definir alcance exacto:** actor/rol, acción (`SELECT`/`INSERT`/`UPDATE`/`DELETE`), tenant y sucursal. Distinguir rol de plataforma, rol POS, permisos de vista y capacidad de negocio.
2. **Inspeccionar la realidad:** leer `AGENTS.md`, `PLATFORM-ROLES.md`, `src/lib/access.ts` y pruebas; revisar el esquema, FKs, triggers, policies RLS y definición desplegada de la RPC. No asumir que la migración más reciente local es la definición que está en producción ni inferir autorización por el botón visible.
3. **Validar identidad/contexto en servidor:** resolver sucursal desde sesión verificada. No confiar en `?sucursal=`, `x-pos-sucursal`, valores de `localStorage` o el `tenant_id` que mande el cliente como prueba de autorización. Cada fila operativa debe guardar una pareja coherente `sucursal_id`/`tenant_id` y referenciar filas del mismo ámbito.
4. **Mantener mínimo privilegio:** preferir RPC estrecha con autorización de rol/capacidad y validación de tenant a grants/RLS amplios. En `SECURITY DEFINER`, fijar `search_path`; revocar `EXECUTE` público cuando corresponda. No usar `service_role`, desactivar RLS ni relajar una policy para “hacer funcionar” una pantalla.
5. **Proteger dependencias y dinero:** antes de borrar, inspeccionar FKs, pedidos abiertos, pagos, comandas y auditoría. Rechazar con un error de negocio claro; no borrar o reasignar órdenes, mesas, pagos o tickets entre sucursales para saltar una restricción.
6. **Probar ambos sentidos:** pruebas positivas de rol autorizado y negativas de rol no autorizado, sesión ausente, otra sucursal y otro tenant; cubrir también URL/RPC directas, no sólo navegación. Confirmar que un fallo no deja línea optimista, pago duplicado ni operación offline fuera de orden.
7. **Aplicar y verificar con seguridad:** añadir una migración idempotente nueva; no ejecutar DML destructivo en producción sin autorización explícita. Para una reparación autorizada, usar transacción y precondiciones, luego volver a leer filas, tenant/sucursal, conteos, total y pagos para comprobar el resultado y que los demás tenants no cambiaron.
8. **Cerrar con evidencia:** ejecutar tests, TypeScript, lint, build y `git diff --check`; documentar qué se verificó en base, navegador y despliegue. No afirmar que una vista está corregida o desplegada si no se pudo comprobarla.

## Estado de calidad

La validación local del 13 de septiembre de 2026 registró TypeScript aprobado, 148 tests aprobados, build aprobado y lint sin errores después de las correcciones automáticas. La validación remota de alertas de seguridad y concurrencia pasó. Los flujos operativos restantes requieren fixtures QA de mínimo privilegio correctamente provisionadas en staging.
