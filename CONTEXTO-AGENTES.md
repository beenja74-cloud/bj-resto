# BJresto · Contexto vigente para agentes

> **Agentes: empiecen por [`docs/CONTINUIDAD-AGENTES.md`](docs/CONTINUIDAD-AGENTES.md)** — estado actual, historial de iteraciones, qué sigue y checklist de cierre.

## Producto

BJresto es una plataforma SaaS multi-tenant y multi-sucursal para restaurantes, cafés, bares y negocios gastronómicos. La relación principal es `saas_restaurantes → saas_sucursales`. Carta, branding, mesas, inventario, pedidos, caja, personal, cachés, auditoría y automatizaciones pertenecen a un tenant y una sucursal verificables. Para el mapa completo de usuarios, clientes, roles y límites de visibilidad, leer [`docs/MAPA-USUARIOS-ROLES-Y-TENANTS.md`](docs/MAPA-USUARIOS-ROLES-Y-TENANTS.md) antes de modificar identidad o permisos.

La arquitectura vigente se documenta en [`docs/ARQUITECTURA-SAAS.md`](docs/ARQUITECTURA-SAAS.md). La ruta de hosting y operación inicial se documenta en [`docs/OPERACION-HOSTING-20-CLIENTES.md`](docs/OPERACION-HOSTING-20-CLIENTES.md).

## Fuente de verdad SQL

La única historia incremental ejecutable es `supabase/migrations/`. Los datos ficticios están separados en `supabase/seeds/demo/branches/`. Los datos declarativos opcionales de cada sucursal viven en `supabase/sucursales/<slug>/`. El material histórico está en `ARCHIVO/` y no se ejecuta.

No se debe ejecutar un seed, fixture o consolidado sobre una base productiva. No se deben guardar secretos, contraseñas, tokens, PIN ni datos personales en el repositorio.

## Flujo comercial vigente

`/demo` registra una solicitud pendiente. El formulario no crea tenant, sucursal, carta ni credencial. El equipo de plataforma revisa la solicitud, prepara la sucursal y confirma manualmente el periodo inicial. Las credenciales se entregan por el canal autorizado y no se persisten en la solicitud.

## Seguridad

La autorización real vive en PostgreSQL mediante RLS, triggers y funciones protegidas. El navegador, localStorage y la cabecera `x-pos-sucursal` sólo son defensas auxiliares. Las operaciones críticas validan actor, tenant, sucursal, rol, sesión, caja e idempotencia server-side.

El outbox valida contexto de tenant y sucursal, usa leases, locks por sucursal, reintentos acotados y cuarentena. Los workers no deben procesar payloads con contexto cruzado.

## Equipo de plataforma

Los permisos del equipo de plataforma se resuelven por identidad autenticada y funciones canónicas. Las contraseñas pertenecen al proveedor de autenticación y nunca se documentan ni se incluyen en archivos.

### Contrato de roles para agentes

Hay dos planos que no deben mezclarse:

| Plano                 | Roles                                    | Alcance                                                                                                   |
| --------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Plataforma SaaS       | `superadmin`, `dueno`, `operador`        | Equipo global, administración de tenants y operación del servicio; se resuelve con `saas_mi_rol()` y RLS. |
| Operación de sucursal | `admin`, `encargado`, `garzon`, `cocina` | Vistas y capacidades del local/sucursal activa; se resuelve con `pos_whoami()` o `staff_login()`.         |

`superadmin` no es un empleado y nunca debe caer a `garzon` por normalización. Al operar una sucursal seleccionada, la sesión efectiva de interfaz puede ser `kind: "admin"`, `role: "admin"`, `platformRole: "superadmin"` y todas las vistas operativas; la autorización efectiva sigue dependiendo de las RPC/RLS de Supabase.

Techos operativos: `admin` todas las vistas locales; `encargado` mesas, caja, cocina, inventario, carta, propinas, premios, cortes y dashboard; `garzon` mesas, caja propia, carta, propinas y premios; `cocina` cocina, carta e inventario sólo lectura. Las vistas asignadas pueden restringir, nunca ampliar, ese techo. Las capacidades sensibles deben pasar por `can()` y nunca por una comprobación visual aislada.

Para cualquier agente, `entryDestination()` es la única fuente para continuar después del ingreso; las rutas operativas protegidas usan `AppShell` y el panel global `/equipo` usa `saas_mi_rol()`. No inventar permisos, no confiar en localStorage como autorización y no saltarse RLS.

## Verificación local

```sh
corepack enable && corepack prepare pnpm@11.25.0 --activate
pnpm install --frozen-lockfile
pnpm test
pnpm check
pnpm lint
pnpm build
```

El repositorio versiona un solo lockfile, `pnpm-lock.yaml`, y la versión de pnpm queda fijada en `packageManager` (`pnpm@11.25.0`). CI instala con Corepack + `pnpm install --frozen-lockfile` y ejecuta los scripts con Node 22. El lint global conserva deuda histórica de formato, por lo que CI verifica con ESLint los archivos JS/TS modificados sin reformatear archivos ajenos al cambio.

```sh
node scripts/verify-supabase-layout.mjs
node scripts/verify-security-contract.mjs
node scripts/verify-phase3-contract.mjs
```

El 13 de septiembre de 2026 la suite local registró 148 tests aprobados, TypeScript aprobado, build aprobado y lint sin errores. Las advertencias restantes son no bloqueantes. Los E2E remotos requieren fixtures de staging y cuentas de mínimo privilegio.

## Regla de actuación

Si falta una sesión autenticada, un tenant, una sucursal, mesas o personal QA, el resultado correcto es bloqueo de precondición. No se deben inventar cobros, reutilizar datos de otra sucursal ni reparar producción desde una copia de trabajo.
