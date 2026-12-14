# Plantilla de sucursal

Copia esta carpeta a `supabase/sucursales/<slug>/` sólo cuando el local necesite versionar su carta o personalidad. Esta carpeta representa **datos opcionales de un único local**, no una migración global.

## Subcarpetas

- `carta/`: categorías, productos, precios, disponibilidad y secciones.
- `branding/`: logo, colores, tipografías, portada, redes y textos públicos.
- `operacion/`: mesas, impresoras y reglas operativas del local.

Cada archivo debe recibir o resolver un `sucursal_id` ya existente, validar que el slug corresponde a ese id y evitar cualquier `UPDATE` sin filtro de sucursal.

No incluir credenciales, PINs reales, tokens, claves de Supabase, datos de clientes ni funciones de Auth. Los roles del equipo, RLS global, `saas_desarrolladores`, `saas_equipo` y `saas_accesos` sólo se gestionan desde las migraciones canónicas y los procedimientos protegidos.

Los archivos vacíos de las subcarpetas son intencionales: sirven como contrato visual para futuros locales.
