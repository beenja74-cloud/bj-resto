# BJresto · SaaS multi-tenant para restaurantes

BJresto es una plataforma SaaS para restaurantes, cafés, bares y negocios gastronómicos con una o más sucursales. Una única base de código atiende múltiples tenants y sucursales, con aislamiento de datos, permisos y operaciones mediante PostgreSQL/Supabase, RLS y funciones protegidas.

La unidad de operación es la **sucursal**. Carta, branding, mesas, autoservicio, cocina, personal, pedidos, caja, pagos, propinas, clientes, inventario, auditoría, impresoras y configuración operativa deben validarse con `tenant_id` y `sucursal_id`.

## Documentación canónica

| Documento                                                                        | Propósito                                                     |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| [`docs/ARQUITECTURA-SAAS.md`](docs/ARQUITECTURA-SAAS.md)                         | Arquitectura vigente, capas, aislamiento y contratos técnicos |
| [`docs/OPERACION-HOSTING-20-CLIENTES.md`](docs/OPERACION-HOSTING-20-CLIENTES.md) | Hosting, Sentry y crecimiento hasta los primeros 20 clientes  |
| [`docs/INDICE-DOCUMENTACION.md`](docs/INDICE-DOCUMENTACION.md)                   | Índice de documentos vigentes y archivados                    |
| [`ONBOARDING-DESARROLLADOR.md`](ONBOARDING-DESARROLLADOR.md)                     | Incorporación y validaciones de desarrollo                    |
| [`PLATFORM-ROLES.md`](PLATFORM-ROLES.md)                                         | Roles y permisos                                              |
| [`roadmap.md`](roadmap.md)                                                       | Roadmap técnico y comercial                                   |
| [`supabase/README.md`](supabase/README.md)                                       | Migraciones, seeds y operación de base de datos               |
| [`ARCHIVO/README.md`](ARCHIVO/README.md)                                         | Política de archivo histórico no operativo                    |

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

## Modelo de acceso

El equipo de plataforma administra el ámbito autorizado. El administrador del tenant gestiona sus restaurantes y sucursales. El encargado opera piso y caja según la configuración de la sucursal. El garzón sólo ve sus mesas, pedidos y propinas permitidas. Cocina sólo ve la operación necesaria para preparar y despachar pedidos.

El efectivo exige una jornada abierta de la misma sucursal. Los pagos con propina exigen una atribución válida y consistente con la mesa y el pedido. El autoservicio no concede acceso a otras mesas ni elimina las validaciones de cobro.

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

## Estado de calidad

La validación local del 13 de septiembre de 2026 registró TypeScript aprobado, 148 tests aprobados, build aprobado y lint sin errores después de las correcciones automáticas. La validación remota de alertas de seguridad y concurrencia pasó. Los flujos operativos restantes requieren fixtures QA de mínimo privilegio correctamente provisionadas en staging.
