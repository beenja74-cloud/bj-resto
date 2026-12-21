# BJresto — Arquitectura SaaS vigente

**Estado:** arquitectura canónica de producto  
**Actualización:** 13 de septiembre de 2026  
**Autor:** Manus AI

## Resumen ejecutivo

BJresto es una plataforma SaaS multi-tenant para restaurantes, cafés, bares y negocios gastronómicos con una o más sucursales. Una única base de código atiende múltiples restaurantes y sucursales, mientras PostgreSQL/Supabase mantiene la autoridad sobre identidad, permisos, integridad transaccional, precios, sesiones POS, auditoría y reconciliación.

La unidad de operación es la **sucursal**. Cada operación de carta, mesas, pedidos, cocina, personal, caja, pagos, propinas, clientes, inventario, branding, impresoras, cachés y cola offline debe resolverse dentro del contexto `tenant_id` y `sucursal_id` correspondiente.

Las rutas públicas de restaurante y carta resuelven la identidad visual de la sucursal en SSR desde el RPC allowlisted `saas_sucursales_publicas`. El slug selecciona una sucursal pública, pero no determina su marca ni autoriza operaciones. El mismo contrato alimenta título, descripción, canonical, Open Graph/Twitter, favicon, Apple touch icon y manifest; las sucursales nuevas no requieren lógica especial por slug. Ver [`IDENTIDAD-PUBLICA-SUCURSALES.md`](IDENTIDAD-PUBLICA-SUCURSALES.md) para fuente, fallbacks, seguridad y pruebas de incorporación.

## Principios no negociables

| Principio             | Aplicación                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------- |
| Multi-tenancy         | Cada restaurante es un tenant lógico. Sus sucursales se relacionan mediante `saas_sucursales.restaurante_id`. |
| Aislamiento           | Toda lectura y escritura operativa valida tenant, sucursal, rol y sesión.                                     |
| Autoridad server-side | El navegador puede enviar contexto auxiliar, pero PostgreSQL deriva y valida la autorización real.            |
| Stateless             | Las réplicas web no almacenan estado crítico de negocio en memoria local.                                     |
| Idempotencia          | Pedidos, líneas, caja, pagos, outbox y reintentos usan claves o contratos idempotentes.                       |
| Evolución segura      | `supabase/migrations/` es la única historia incremental aplicable a una base existente.                       |
| Datos seguros         | Las claves de servicio, contraseñas, PIN, tokens y datos personales no se versionan.                          |

## Capas del sistema

| Capa               | Responsabilidad                                             | Componentes actuales                             |
| ------------------ | ----------------------------------------------------------- | ------------------------------------------------ |
| Presentación       | Rutas, shell POS, carta pública, administración y operación | TanStack Start, React, TypeScript, Vite          |
| Estado de cliente  | Estado efímero, caché, modo offline y cola local            | Zustand, React Query, IndexedDB y fallback local |
| Integración        | Auth, RPC, Storage, Realtime y funciones remotas            | Supabase JS y clientes server/client             |
| Autoridad de datos | RLS, triggers, funciones protegidas, precios y conciliación | PostgreSQL/Supabase                              |
| Automatización     | Reconciliación, expiración, outbox y limpieza               | `pg_cron`, Edge Functions y workers              |
| Observabilidad     | Alertas sanitizadas, auditoría y errores de aplicación      | Auditoría interna y futura integración Sentry    |

## Modelo de acceso

El sistema distingue entre el equipo de plataforma, administradores del tenant, encargados de sucursal, garzones y cocina. El equipo de plataforma puede auditar el ámbito autorizado. El administrador del tenant administra sus restaurantes y sucursales. El encargado opera piso y caja según la configuración de la sucursal. El garzón sólo accede a sus mesas, pedidos y propinas permitidas. Cocina accede exclusivamente a la información necesaria para preparar y despachar pedidos.

Los pagos en efectivo exigen una jornada abierta de la misma sucursal. Los cobros con propina requieren una atribución válida y consistente con la mesa y el pedido. Una mesa de autoservicio no amplía el acceso a otras mesas ni elimina la validación de cobro.

## Aislamiento de procesos

El outbox y sus workers conservan `tenant_id`, `sucursal_id`, clave idempotente, lease, reintentos limitados, estado terminal y cuarentena de errores. Un worker debe rechazar cualquier payload cuyo tenant o sucursal no coincida con la operación. Los locks distribuidos se toman por sucursal para evitar que dos procesos crucen caja, conciliación o inventario.

Las tablas internas no se exponen para DML directo a `anon` o `authenticated`. Las operaciones críticas pasan por funciones protegidas con `search_path` explícito, grants mínimos y validación del actor. Las funciones públicas se limitan a los flujos deliberadamente públicos, como carta, autoservicio controlado o inicio de sesión POS.

## Estructura de código

| Ruta                   | Uso                                              |
| ---------------------- | ------------------------------------------------ |
| `src/routes/`          | Coordinación de rutas y composición de pantallas |
| `src/components/pos/`  | Componentes de dominio y primitives visuales     |
| `src/hooks/`           | Flujos con estado complejo                       |
| `src/lib/`             | Reglas de negocio, integración y utilidades      |
| `supabase/migrations/` | Evolución incremental canónica de base de datos  |
| `supabase/functions/`  | Automatizaciones y workers remotos               |
| `supabase/seeds/demo/` | Fixtures ficticias para QA/staging               |
| `scripts/`             | Verificadores y E2E reproducibles                |
| `ARCHIVO/`             | Material histórico no operativo                  |

## Contrato de despliegue

El frontend y las solicitudes deben poder escalar horizontalmente. El estado durable permanece en Supabase/PostgreSQL. Los secretos llegan sólo mediante variables de entorno o el gestor de secretos de la plataforma. Cada ambiente mantiene proyectos, dominios, credenciales, buckets, logs y datos separados.

Los cambios de esquema se aplican mediante migraciones nuevas. No se editan ni reordenan migraciones ya aplicadas. Antes de promover un release se ejecutan typecheck, tests, build, verificadores de layout, validadores de seguridad y E2E en staging.

## Estado de validación actual

La validación local del 13 de septiembre de 2026 registró TypeScript aprobado, 148 tests aprobados, build aprobado y lint sin errores después del autofix. La validación remota de alertas de seguridad y concurrencia pasó. Los flujos operativos restantes requieren fixtures QA de mínimo privilegio correctamente provisionadas en staging.

## Documentos canónicos relacionados

- [`README.md`](../README.md): entrada breve del repositorio.
- [`ONBOARDING-DESARROLLADOR.md`](../ONBOARDING-DESARROLLADOR.md): incorporación y controles de desarrollo.
- [`PLATFORM-ROLES.md`](../PLATFORM-ROLES.md): permisos y roles de plataforma.
- [`roadmap.md`](../roadmap.md): prioridades de producto y deuda técnica.
- [`OPERACION-HOSTING-20-CLIENTES.md`](OPERACION-HOSTING-20-CLIENTES.md): ruta de despliegue hasta los primeros 20 clientes.
- [`IDENTIDAD-PUBLICA-SUCURSALES.md`](IDENTIDAD-PUBLICA-SUCURSALES.md): contrato de metadata, logos, favicon, preview social y manifest por sucursal.
- [`ARCHIVO/README.md`](../ARCHIVO/README.md): política de material histórico no operativo.
