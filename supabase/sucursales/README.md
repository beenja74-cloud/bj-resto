# Sucursales

Esta carpeta contiene únicamente **datos y personalización por local**. No contiene migraciones estructurales ni autorización global.

## Estructura

- `_plantilla/`: contrato para crear archivos de un nuevo local.
- `<slug-sucursal>/carta/`: categorías, productos, precios y disponibilidad.
- `<slug-sucursal>/branding/`: logo, colores, tipografías, portada, redes y textos.
- `<slug-sucursal>/operacion/`: mesas, impresoras y reglas propias del local.

Los fixtures ficticios fueron separados en `supabase/seeds/demo/branches/` y no deben ejecutarse sobre bases reales.

## Reglas obligatorias

Cada script debe recibir un `sucursal_id` existente o resolverlo mediante un slug validado. Toda lectura y escritura debe filtrar por esa sucursal. No se permiten `create table`, `alter table`, funciones globales ni cambios de RLS dentro de esta carpeta.

Los archivos de un local no pueden modificar `saas_equipo`, `saas_admins`, `saas_desarrolladores`, `saas_accesos`, `user_roles`, Auth ni funciones `saas_*` de autorización. No deben incluir contraseñas, PINs reales, tokens ni claves de Supabase.

La plantilla y los datos locales se revisan en staging antes de cualquier aplicación. El esquema global y el flujo de activación de demos se gestionan únicamente en `supabase/migrations/`.
