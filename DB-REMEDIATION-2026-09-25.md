# Cierre de remediación de base de datos — 2026-09-25

Proyecto Supabase: `nvbrgayfxauqbzwhynmb`

## Migraciones aplicadas por el conector Supabase

1. `autoservicio_rpc_tenant_session_guards`
   - `pos_autoservicio_solicitudes()` exige sesión POS y filtra por sucursal actual.
   - `pos_autoservicio_por_cobrar()` exige permisos de caja/finanzas/admin y filtra por sucursal.
   - `pos_autoservicio_cobrado()` y `pos_autoservicio_cobrado_por()` exigen permisos operativos y mantienen el límite de sucursal.
2. `consolidate_pos_core_permissive_rls`
   - Fusionó las políticas permisivas superpuestas de `orders`, `order_lines` y `kitchen_tickets` por acción, preservando las condiciones OR.
3. `consolidate_remaining_permissive_rls`
   - Fusionó las políticas restantes de catálogo, recetas, terminales, impresión, salón y tablas SaaS.
   - La verificación SQL quedó en `0` grupos con múltiples políticas permisivas por rol/acción.
4. `omit_internal_objects_from_pg_graphql`
   - Añadió comentarios `@graphql({"omit": true})` a los objetos internos sin revocar el acceso REST.

## Verificaciones

- Los cuatro RPC críticos tienen guardas de sucursal y sesión.
- Consulta directa sobre `pg_policies`: `groups_remaining = 0`.
- Las cuatro migraciones aparecen registradas en la lista remota de migraciones.
- Las advertencias de GraphQL permanecen en el advisor de Supabase pese a los comentarios omit; el advisor continúa detectándolas por los grants REST. No se revocaron grants porque el cliente usa REST/RPC y hacerlo rompería el POS.
- Los avisos de `SECURITY DEFINER` anónimos se mantienen para los RPC intencionalmente públicos (login, carta pública, autoservicio y POS con token); los RPC críticos de cobro/autoservicio ahora validan sesión y alcance antes de mutar datos.
- La validación local no se ejecutó porque el proyecto no tiene `node_modules` instalado en el sandbox actual.

## Pendientes seguros para otra ventana

- Ejecutar el smoke test con una sesión POS real de cada rol (`caja`, `garzón`, `cocina`, `admin`) y una prueba cruzada entre dos sucursales.
- Confirmar en el panel de Supabase si el cache del advisor GraphQL se actualiza; no revocar SELECT REST sin validar todos los usos del cliente.
- Revisar los avisos INFO de índices no usados y tablas históricas `respaldo_94`; no se eliminaron automáticamente para evitar pérdida o regresión.

## Revisión del video de issues

El video corresponde al panel de advisors y muestra principalmente advertencias `Public Can Execute SECURITY DEFINER Function`, `Signed-In Users Can Execute SECURITY DEFINER Function` y `Unused Index`. Las políticas RLS múltiples que también aparecen en el contexto ya fueron verificadas con una consulta directa y están en cero.

Como corrección adicional derivada de los fotogramas, se aplicó `revoke_unused_pos_helper_execute`, retirando `EXECUTE` para `anon` y `authenticated` de `public.pos_actor_sucursal()` y `public.pos_authorize(text,text)`, que no son invocados directamente por el cliente. La verificación confirmó `anon_exec=false` y `auth_exec=false` para ambos.

No se eliminaron automáticamente los 113 índices marcados como no usados: ese advisor es una señal estadística, no una prueba de que sean eliminables. Quitarlos sin revisar planes de consulta, claves foráneas, unicidad y carga real puede degradar el POS o romper integridad. Los índices duplicados exactos ya habían sido tratados en migraciones anteriores.

## Parche adicional aplicado

Se aplicó `drop_exact_duplicate_indexes_and_internal_theme_helper` y `finish_duplicate_index_and_theme_helper_revoke`. Se eliminaron los índices duplicados exactos que estaban cubiertos por restricciones PK/UNIQUE, se retiró el último duplicado restante de `saas_avisos_cobro`, y se revocó también el grant heredado de `PUBLIC` para `public.pos_carta_theme_actual()`.

Verificación final: `duplicate_groups = 0`, `rls_multiple_groups = 0`, y `anon_exec = false`, `authenticated_exec = false`, `public_exec = false` para `pos_carta_theme_actual()`.
