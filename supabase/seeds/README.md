# Seeds opcionales

Los seeds son datos de negocio ficticios y no forman parte del esquema global. Se ejecutan sólo en local o staging, después de las migraciones y nunca sobre una base productiva.

`demo/branches/_datos-prueba/` contiene cartas, branding, mesas, inventario y personal de prueba para demostrar que cada sucursal queda aislada. Los PINs de esos archivos son deliberadamente conocidos y no deben reutilizarse en clientes.

Para una sucursal real, crear archivos en `supabase/sucursales/<slug>/` y pasar siempre el `sucursal_id` existente. No copiar seeds de demo a una instalación de cliente.
