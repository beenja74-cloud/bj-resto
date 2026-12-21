# Supabase: estructura SaaS y reglas de ejecución

Este repositorio usa un modelo **SaaS multi-restaurante y multi-sucursal**. El esquema global vive en una única historia de migraciones. Los datos de carta, branding, mesas, personal y operación pertenecen a una sucursal concreta y sólo se cargan de forma opcional.

> **Regla de producción:** sólo se ejecutan migraciones versionadas mediante el flujo controlado de Supabase. Seeds, snapshots y material archivado no se aplican sobre una base con datos reales.

## Fuentes de verdad

| Ruta                                | Propósito                                                                                                                                                                                                                     |                                         ¿Se ejecuta en producción? |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -----------------------------------------------------------------: |
| `supabase/migrations/`              | Migraciones estructurales versionadas para Supabase CLI. Incluye el modelo SaaS, RLS, funciones de seguridad y el flujo vigente de demo manual. La baseline vigente es `20260913000000_canonical_saas_security_baseline.sql`. | Sí, mediante el flujo controlado de migraciones y revisión previa. |
| `supabase/DEPRECATED-MIGRATIONS.md` | Inventario de migraciones históricas que no deben copiarse, repetirse ni usarse como bootstrap.                                                                                                                               |                             No; sólo auditoría y operación segura. |
| `supabase/sucursales/<slug>/`       | Archivos opcionales de un local real. Cada script recibe un `sucursal_id` existente y sólo toca datos de ese local.                                                                                                           |                                       Sólo con revisión y staging. |
| `supabase/seeds/demo/branches/`     | Fixtures no productivos para probar aislamiento entre locales. Incluyen PINs de prueba y datos ficticios.                                                                                                                     |                                            No. Sólo staging/local. |
| `ARCHIVO/`                          | Material histórico y de auditoría. No representa el flujo de actualización SaaS.                                                                                                                                              |                                                                No. |
| `supabase/legacy/sql-ordenado/`     | Fragmentos históricos y snapshots manuales conservados para auditoría y recuperación de contexto.                                                                                                                             |                                                                No. |

## Orden de despliegue actual

Para una base existente se revisa el estado de `supabase/migrations/` y se ejecutan únicamente las migraciones pendientes con el mecanismo de Supabase. No se pegan fragmentos sueltos desde `sql-ordenado`.

Las migraciones `99` a `103` ya forman parte de la historia canónica. La `102` es la transición comercial importante: una solicitud pública **no crea restaurante, sucursal, días de prueba ni credenciales**. El equipo de desarrollo revisa la solicitud y activa manualmente siete días desde el panel.

Las migraciones históricas no se borran ni se renombran porque ya forman parte del historial de Supabase. Las familias problemáticas de grants/RLS están inventariadas en `DEPRECATED-MIGRATIONS.md`; las correcciones nuevas deben entrar por una migración incremental única y revisable, no mediante otro parche contradictorio.

La migración `104` añade la última capa de validación y límites para formularios demo. La activación sigue siendo manual y no se delega al navegador del prospecto.

## Aislamiento por sucursal

Cada tabla operativa debe tener `sucursal_id` cuando su contenido pertenece a un local. Las políticas RLS y las funciones de acceso deben validar esa columna. El frontend envía `x-pos-sucursal`, y el almacenamiento local usa claves con el slug de la sucursal. Cambiar de local fuerza recarga y limpia cachés para no mostrar temporalmente datos del local anterior.

Los archivos de `supabase/sucursales/<slug>/` pueden contener únicamente:

- carta: categorías, productos, precios y disponibilidad;
- branding: logo, colores, tipografías y textos públicos;
- operación: mesas, impresoras y configuración propia del local.

No pueden crear tablas globales, modificar roles del equipo, insertar credenciales de Auth, cambiar RLS global ni escribir funciones `saas_*` de autorización.

## Modelo comercial vigente

La demo tiene **siete días gratuitos**, pero no se activa automáticamente. El formulario sólo registra un prospecto pendiente y permite al equipo contactarlo por WhatsApp o correo. El equipo de desarrollo prepara la sucursal, carga la carta inicial y entrega las credenciales por el canal directo acordado.

El texto promocional de `/demo` comunica que el perfil de branding del local se carga en la carta y que logo, colores, tipografías y textos son modificables con el equipo de desarrollo. Las recomendaciones y el feedback de usuarios se reciben como parte del acompañamiento.

## Material histórico

Los snapshots, consolidaciones y fragmentos antiguos se conservan bajo `ARCHIVO/` o en las carpetas históricas de Supabase únicamente para auditoría. No deben presentarse al equipo comercial ni al usuario final como el camino normal de instalación.

## Seguridad de formularios demo

El cliente normaliza los datos antes de enviarlos, pero la validación importante vive en PostgreSQL. La migración `104` rechaza campos con controles o marcas HTML simples, valida correo y WhatsApp, usa llamadas RPC parametrizadas y aplica límites por identidad y ventana temporal. El honeypot sigue activo.

Estas medidas reducen abuso; no sustituyen un proveedor de correo, verificación de WhatsApp, WAF o monitoreo de producción.

## Verificaciones antes de aplicar cambios

1. Ejecutar `node scripts/verify-supabase-layout.mjs`.
2. Revisar el SQL generado y sus dependencias.
3. Aplicar en staging, nunca directamente desde un fixture.
4. Probar dos sucursales con cartas y branding distintos.
5. Confirmar que un usuario de una sucursal no lee ni escribe datos de otra.
6. Probar el flujo `/demo` hasta estado pendiente y luego confirmar manualmente desde `/equipo` en staging.
7. Confirmar que `saas_demo_solicitudes.clave_acceso` permanece nula.

No se guardan contraseñas ni claves de Supabase en este repositorio.

## Logs y aislamiento por sucursal

La migración `migrations/20260910050000_logs_scope_by_branch.sql` es la fuente canónica para el aislamiento de la bitácora. Debe ejecutarse después de las migraciones de identidad POS y del panel SaaS. Añade `sucursal_id` a eventos, sesiones y dispositivos; rellena datos históricos sólo cuando el empleado permite determinar el local; y reemplaza las RPC de lectura para que el superadmin vea todos los locales, el equipo asignado vea únicamente sus sucursales y el dueño o administrador del restaurante vea sólo su propia sucursal.

La sucursal de un evento nuevo se obtiene dentro de PostgreSQL desde el token de sesión y `staff.sucursal_id`. No se debe aceptar una sucursal enviada por el cliente en el payload del log. La pantalla `RegistrosSaas` es la vista maestra filtrable del equipo; la ruta operativa de logs usa las RPC `admin_logs`, `admin_log_sessions` y `admin_log_devices`, que aplican el alcance del token.
