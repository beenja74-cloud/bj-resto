# Operación segura de Supabase

Este documento separa los controles reproducibles por migración de los controles que deben configurarse y verificarse en el proyecto Supabase.

## Antes de aplicar migraciones

Aplicar únicamente `supabase/migrations/` mediante el mecanismo de migraciones de Supabase, en un proyecto de staging. No ejecutar material de `ARCHIVO/`, `supabase/legacy/` ni `sql/archive/` sobre una base existente. Confirmar que el proyecto destino y el commit coinciden con la orden de cambio.

El QA remoto debe recibir `TEST_SUPABASE_URL`, `TEST_SUPABASE_KEY`, `TEST_EMAIL` y `TEST_PASSWORD` por variables de entorno. Los scripts ya no incluyen un endpoint ni una clave por defecto. Por seguridad, el QA bloquea el proyecto productivo conocido salvo que se indique explícitamente `ALLOW_PRODUCTION_QA=1`.

## Password Protection

La protección contra contraseñas filtradas no se habilita mediante estas migraciones SQL. Debe activarse desde **Supabase Dashboard → Authentication → Password Protection** y verificarse en el proyecto correcto. Registrar como evidencia la fecha, proyecto y estado habilitado. Probar también recuperación de cuenta, revocación de sesiones y MFA según la política del producto.

## Verificaciones remotas obligatorias

Antes de declarar cierre, guardar evidencia de:

1. Estado de RLS y políticas en las tablas internas.
2. Privilegios efectivos de `anon`, `authenticated`, `public` y `service_role`.
3. Inventario de funciones `SECURITY DEFINER`, firmas, `search_path` y grants de ejecución.
4. Objetos GraphQL expuestos y consumidores autorizados.
5. Password Protection, MFA y políticas de sesión.
6. Resultado de E2E por tenant, sucursal y rol.

La evidencia debe incluir el identificador exacto de cada migración aplicada. En el proyecto remoto `nvbrgayfxauqbzwhynmb`, las migraciones canónicas de esta fase son `20260912191513_revoke_direct_internal_table_grants` y `20260912191819_explicit_deny_internal_tables_and_graphql`; los archivos locales fueron sincronizados con esos identificadores.

## QA RLS

Ejecutar:

```bash
TEST_SUPABASE_URL=https://<staging>.supabase.co \
TEST_SUPABASE_KEY=<publishable-key> \
TEST_EMAIL=<qa-user> \
TEST_PASSWORD=<qa-password> \
node scripts/qa-rls-deny-concurrency.mjs
```

El script sólo lee la columna `id` y espera cero filas para `anon` y `authenticated` en las 12 tablas internas. Una respuesta vacía se considera denegación efectiva; una fila visible es una falla. El script no inserta, actualiza ni elimina datos.

## Criterio de promoción

No promover a producción si falla una prueba E2E, si existen funciones públicas sin clasificación, si GraphQL mantiene exposición sin consumidor documentado, si el estado remoto no coincide con las migraciones canónicas o si Password Protection no está habilitada.
