# Operación de producción de BJresto

## Matriz de endpoints

| Endpoint                           | Exposición                              | Autorización                                                      | Protección adicional                                                                                                       |
| ---------------------------------- | --------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `/api/health`                      | Pública                                 | Ninguna; no devuelve credenciales ni datos de negocio             | `cache-control: no-store`, timeout de Supabase de 2,5 s                                                                    |
| `/api/public/pos-terminal-charge`  | Pública en URL, privada en capacidad    | `withTenant`, sesión de turno, sucursal y permiso `cobrar`        | Validación Zod, payload máximo de 16 KiB, límite 40 llamadas por local/minuto, secreto del proveedor sólo en servidor      |
| `/api/public/pos-terminal-webhook` | Pública para el proveedor               | Firma HMAC obligatoria; no usa datos del navegador para autorizar | Payload máximo de 128 KiB, comparación en tiempo constante, límite 120 avisos por local/minuto, idempotencia por intención |
| RPC y tablas Supabase              | Cliente autenticado o público según RLS | RLS, funciones RPC y cabeceras de contexto de sucursal/turno      | Cliente público sin service role; operaciones sensibles delegadas a RPC o servidor                                         |

## Health check

El despliegue debe comprobar `GET /api/health` después de publicar. Un estado `200` significa que la aplicación responde y que el health endpoint de Supabase respondió correctamente. Un estado `503` debe detener la promoción y activar revisión de variables o conectividad.

## Despliegue y rollback

Cada despliegue debe identificarse con el commit o tag publicado. Antes de promover a producción se ejecutan `corepack enable && corepack prepare pnpm@11.25.0 --activate`, `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm test`, `pnpm build` y `pnpm security:scan-client`, además de ESLint sobre los archivos JS/TS modificados. El lint global aún tiene deuda histórica de formato y no debe inducir una reformateada masiva durante un despliegue. El rollback consiste en volver a publicar el artefacto `.output` de la versión anterior, sin revertir migraciones automáticamente.

Las migraciones de Supabase se aplican por pipeline y en orden. Una migración que cambie permisos, RLS o funciones RPC debe tener una prueba negativa de aislamiento por tenant y sucursal antes de promoverse.

## Backups y restore

La restauración debe ensayarse en un proyecto de staging aislado antes del go-live. El responsable debe registrar fecha del backup, versión del esquema, tiempo de restauración, validación de RLS y resultado de una prueba de lectura/escritura sintética. Este paso requiere acceso administrativo al proyecto Supabase y no se puede certificar desde un checkout local.

## Incidentes

Ante errores de pagos, RLS o cola offline, conservar el identificador de despliegue, hora local, sucursal afectada y mensaje sanitizado. No registrar PIN, tokens, cookies, correos completos, payloads de pago ni secretos. Para pagos electrónicos se debe conciliar contra el proveedor antes de reintentar manualmente.
