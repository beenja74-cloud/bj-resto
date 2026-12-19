# Routes

TanStack Start usa **file-based routing**. Cada archivo `.tsx` en este directorio define una ruta. No se deben crear `src/pages/`, `src/routes/_app/index.tsx` ni `app/layout.tsx`; el único layout raíz es `src/routes/__root.tsx`.

## Rutas principales

| Archivo                    | URL                     | Alcance                                   |
| -------------------------- | ----------------------- | ----------------------------------------- |
| `index.tsx`                | `/`                     | Landing pública principal                 |
| `app.mesas.tsx`            | `/app/mesas`            | Mapa de mesas autenticado                 |
| `carta.index.tsx`          | `/carta`                | Selector de sucursal                      |
| `carta.$sucursal.tsx`      | `/carta/:sucursal`      | Carta pública por sucursal                |
| `c.$sucursal.tsx`          | `/c/:sucursal`          | Alias público de carta                    |
| `demo.tsx`                 | `/demo`                 | Solicitud de trial manual                 |
| `presentacion.tsx`         | `/presentacion`         | Landing pública                           |
| `auth.tsx`                 | `/auth`                 | Acceso de administradores y equipo SaaS   |
| `ingreso.tsx`              | `/ingreso`              | Acceso POS por PIN y sucursal             |
| `equipo.tsx`               | `/equipo`               | Panel de superadmin/equipo                |
| `dashboard.tsx`            | `/dashboard`            | Panel operativo                           |
| `caja.tsx`                 | `/caja`                 | Cobros y caja                             |
| `finanzas.tsx`             | `/finanzas`             | Conciliación, cierres y métricas          |
| `garzon.tsx`               | `/garzon`               | Operación del garzón                      |
| `cocina.tsx`               | `/cocina`               | Operación de cocina                       |
| `agradecimientos.tsx`      | `/agradecimientos`      | Transparencia pública con branding global |
| `trabaja-con-nosotros.tsx` | `/trabaja-con-nosotros` | Colaboración pública con branding global  |
| `privacidad.tsx`           | `/privacidad`           | Privacidad                                |
| `terminos.tsx`             | `/terminos`             | Términos                                  |

Las páginas públicas comparten el branding global del servicio mediante el layout raíz. La carta pública puede imponer adicionalmente branding propio de la sucursal. El logo de una sucursal no debe filtrarse a otra.

`routeTree.gen.ts` es generado automáticamente. No editarlo manualmente.

## Convenciones

Las rutas dinámicas usan `$`, por ejemplo `users/$id.tsx` se publica como `/users/:id`. Los layouts usan `_layout.tsx` y el layout raíz usa `__root.tsx`; se debe preservar `<Outlet />`.
