# Identidad pública dinámica por sucursal

**Estado:** contrato vigente de las rutas públicas de restaurante y carta
**Actualización:** 21 de diciembre de 2026

## Objetivo

Cada sucursal pública debe presentar su propia identidad en la landing, la carta, los enlaces QR, los metadatos sociales, el favicon, el icono de Apple y el manifest PWA. La identidad se resuelve desde datos públicos de la sucursal; una sucursal nueva debe funcionar sin agregar una condición por slug ni desplegar lógica específica para ese cliente.

El piloto de BDM Lounge usa la misma ruta de datos que las demás sucursales. Su logo registrado en base de datos es `https://bjresto.com/assets/bdm-lounge/bdm-lounge-logo.webp`; el recurso `.png` no existe y devuelve `404`. Este valor no es una excepción codificada en el renderer de metadata.

## Rutas cubiertas

| URL pública              | Canonical          | Uso                                                       |
| ------------------------ | ------------------ | --------------------------------------------------------- |
| `/restaurante/$sucursal` | La misma landing   | Presentación del restaurante/sucursal                     |
| `/carta/$sucursal`       | La misma carta     | Carta pública                                             |
| `/c/$sucursal`           | `/carta/$sucursal` | Alias QR histórico; conserva el destino canónico de carta |

El loader raíz de `src/routes/__root.tsx` detecta estas rutas y obtiene la identidad en SSR. Los componentes y la hidratación reutilizan la respuesta de la carga inicial; no se depende de `useEffect` ni de que el bot social ejecute JavaScript.

## Fuente y seguridad de datos

La fuente es la RPC pública `saas_sucursales_publicas`, definida y concedida a `anon` y `authenticated` por la migración `supabase/migrations/20261219130000_public_catalog_hide_archived_test.sql`. La función devuelve sucursales activas, no archivadas ni identificadas como registros de prueba. El lookup consulta la RPC y filtra una coincidencia exacta del `slug` solicitado.

La implementación está en:

- `src/lib/public-branch-meta.server.ts`: consulta REST del RPC con clave publicable, timeout de 5 segundos y proyección allowlisted.
- `src/lib/public-branch-meta.functions.ts`: server function GET que valida el slug y marca la respuesta `no-store`.
- `src/lib/public-branch-meta.ts`: sanitización, mapping de metadata/canonical y generación del manifest.
- `src/routes/api/public/branch-manifest.ts`: endpoint JSON del manifest individual.
- `src/routes/__root.tsx`: integración de loader SSR, tags y links del documento.

Sólo se usan nombre de sucursal, nombre de restaurante, `logo_url`, color, título y bajada públicos, y comuna. No consultar tablas SaaS privadas desde esta ruta, no aceptar como autorización el slug y no usar `service_role`. El RPC es una fuente pública de lectura, no una autorización para operaciones de negocio.

## Mapping de identidad

- Título de landing: `landing_titulo` configurado o nombre del restaurante/sucursal.
- Título de carta: `Carta de {restaurante · sucursal}`.
- Descripción de landing: `landing_bajada` o texto derivado de nombres y comuna; la carta usa una descripción pública estándar con el nombre validado.
- Imagen Open Graph/Twitter: `logo_url` público válido por HTTPS; si no hay uno válido, se usa la imagen neutral de BJresto, nunca una imagen de otro tenant ni una foto arbitraria de producto.
- Favicon y Apple touch icon: el logo configurado; si falta, icono neutral de BJresto.
- Color de tema: color hexadecimal validado o `#fcfbf8`.
- Canonical: URL pública absoluta en `https://bjresto.com`; el alias `/c/` se canoniza a `/carta/`.
- `og:*` y Twitter se generan juntos y describen la misma ruta/identidad. `og:image:alt` identifica el logo del restaurante.
- Manifest: `/api/public/branch-manifest?slug={slug}`; nombre, descripción, color, icono y `start_url` corresponden a la sucursal.

El logo debe ser una URL absoluta o relativa que se normaliza a HTTPS. Se rechazan esquemas no seguros y textos vacíos/excesivos. No se inventa la marca a partir del slug.

## Sucursal inexistente o lookup no disponible

Un slug inválido, una sucursal inexistente, archivada/inactiva o una falla/timeout de la RPC no debe heredar metadata de otra sucursal. Para la página se sirve identidad neutral, `noindex, nofollow` y el link al manifest genérico. La API dinámica del manifest responde `400` para slug inválido, `404` para sucursal no disponible y `503` con `Cache-Control: no-store` si la fuente pública falla; los manifests exitosos usan caché pública breve (5 minutos, con `stale-while-revalidate=600`). Investigar el fallo por separado: no “resolverlo” ampliando grants, leyendo tablas privadas o usando credenciales de servicio.

## Incorporar y pilotear una sucursal

1. Crear la sucursal y completar en la administración/base de datos los campos públicos que correspondan: nombre, slug estable, logo oficial HTTPS, color y textos públicos de landing. No añadir una rama en código por cliente.
2. Confirmar que está activa y no archivada y que aparece en la RPC pública. Usar una sucursal de QA autorizada para verificar el onboarding antes de replicar el flujo a clientes.
3. Probar el mapping con cobertura de logo configurado, logo ausente/URL inválida, slug desconocido, error de lookup y alias canónico. Mantener los tests en `src/lib/public-branch-meta.test.ts`.
4. Verificar la respuesta HTTP cruda (HTML inicial) de las tres rutas aplicables. Confirmar `title`, `description`, canonical, robots, Open Graph, Twitter, favicon, Apple touch icon y manifest. Comprobar que la imagen social y los iconos enlazados responden con estado 200 y un tipo MIME correcto.
5. Solicitar el manifest para el slug y confirmar que los campos de identidad coinciden con la base de datos, sin datos de otra sucursal. Probar además una sucursal sin logo configurado.
6. Ejecutar las validaciones del proyecto (tests, `pnpm check`, build, ESLint de archivos modificados y `git diff --check`) y revisar el HTML generado después del despliegue.
7. Si el HTML nuevo está correcto pero una red social sigue mostrando una imagen anterior, considerar el caché propio de WhatsApp/Facebook/X y solicitar su recrawl; no cambiar el logo correcto para compensar un preview cacheado.

## Límites del contrato

Esta metadata identifica páginas públicas, no establece identidad de sesión ni concede permisos. Los datos visibles deben ser deliberadamente públicos y la RPC debe continuar limitando sucursales no publicables. Si se agregan campos, primero confirmar la firma real del RPC y su migración; cambiar en conjunto el allowlist, los tests y esta guía. La identidad visual puede mejorarse por configuración, pero no mediante defaults específicos de un slug.
