# Deprecaciones y archivado de Supabase

## Regla principal

`supabase/migrations/` es la única fuente ejecutable para actualizar una base existente. Las migraciones aplicadas forman parte del historial de despliegue y no deben renombrarse, reordenarse ni editarse para “limpiarlas”. Una corrección posterior se incorpora como una nueva migración con timestamp superior.

## Bootstrap y consolidaciones históricas

Los bootstrap y consolidaciones históricos están archivados y no forman parte del flujo vigente. No deben ejecutarse sobre una base con datos, una base de cliente ni después de migraciones canónicas.

Se conservan sólo para recuperación de contexto y pruebas de laboratorio. Las instalaciones y actualizaciones actuales deben partir de migraciones versionadas y seeds de demo separados.

## `supabase/legacy/`

El contenido de `supabase/legacy/` está archivado. Incluye snapshots, SQL consolidado y fragmentos que precedieron al modelo multi-tenant. Puede contener definiciones reemplazadas, políticas RLS antiguas, tablas sin `sucursal_id`, permisos demasiado amplios o datos de prueba. No se debe copiar una sección aislada a producción.

Cuando un archivo archivado sea útil para una corrección, primero se debe:

1. comparar con el esquema y las políticas vigentes;
2. verificar tenant, sucursal, RLS, `search_path`, `SECURITY DEFINER`, idempotencia y claves foráneas;
3. convertir el cambio en una migración nueva y revisable;
4. ejecutarlo en staging y probar dos sucursales;
5. dejar constancia en el reporte de despliegue.

## Qué se archiva

Se archivan consolidaciones redundantes, seeds históricos, snapshots manuales y scripts que dejaron de ser compatibles con el SaaS multi-tenant. No se archiva una migración canónica ya aplicada sólo por ser antigua: se preserva para que el historial de Supabase siga siendo reproducible.

En la refactorización del 12-09-2026 también se archivaron los SQL sueltos en `sql/archive/20260912-loose-sql/` y los diagnósticos/pruebas remotas one-off en `scripts/archive/20260912-one-off-qa/`. Los scripts activos y sus contratos están indexados en `scripts/README.md`; el SQL histórico está indexado en `sql/README.md`.

Los artefactos `.output/`, `dist/` y `.wrangler/` no son código fuente: se eliminan y regeneran en cada build o deploy.

## Criterios de rechazo

Un cambio no puede entrar a `supabase/migrations/` si contiene credenciales, datos reales de prueba, contraseñas, claves de servicio, SQL de una sucursal que modifique el esquema global, funciones que confíen sólo en el navegador, políticas RLS sin alcance de tenant/sucursal o pagos en efectivo sin control de caja.

## Verificación

```sh
node scripts/verify-supabase-layout.mjs
pnpm test
pnpm check
pnpm build
```

El verificador debe continuar considerando únicamente `supabase/migrations/` como historia canónica y `supabase/seeds/demo/branches/` como fixtures permitidos.

## Retiro definitivo del legado

Archivar no equivale todavía a borrar. Para eliminar un lote se requiere una búsqueda sin referencias en código, `package.json`, CI, schedulers, documentación operativa y procedimientos de despliegue; además, el resultado QA debe estar conservado en un reporte y existir una sustitución canónica. La eliminación se hará en una entrega separada y siempre seguida de tests, typecheck, validadores y build.
