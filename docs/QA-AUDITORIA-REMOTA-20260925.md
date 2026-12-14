# Auditoría remota de Supabase — sólo lectura

**Fecha:** 25 de septiembre de 2026 (hora Chile)  
**Alcance:** metadatos de proyecto, historial de migraciones, columnas, firmas de funciones, extensiones y triggers. No se consultaron filas funcionales, secretos de Vault ni credenciales de personas. No se ejecutaron escrituras, DDL ni login de trabajadores.

## Fuentes consultadas

- Conector Supabase de esta sesión: `list_projects`, `get_project`, `list_branches`, `list_migrations` y consultas de catálogo vía `execute_sql` sobre `information_schema`, `pg_proc`, `pg_trigger`, `pg_constraint` y `pg_extension`.
- Proyecto devuelto por `list_projects`: `RESTO-SAAS`, ref `nvbrgayfxauqbzwhynmb`, estado `ACTIVE_HEALTHY`, Postgres 17.6.1.
- URL pública de proyecto derivada del ref: `https://nvbrgayfxauqbzwhynmb.supabase.co`.

## Hallazgos verificables

1. Sólo existe un proyecto accesible y se llama `RESTO-SAAS`; `list_branches` devolvió una lista vacía. No hay evidencia de un entorno/branch de staging aislado.
2. La última migración remota registrada es `20260925215532_finish_duplicate_index_and_theme_helper_revoke`. La migración local de RUT original (`20260925210000`) tendría una versión anterior al estado remoto, por eso se renumeró localmente como `20260926000500_staff_rut_branch_login.sql`.
3. Las extensiones `supabase_vault` (0.3.1) y `pgcrypto` (1.3) están instaladas. El catálogo confirma la firma de `vault.create_secret(text,text,text,uuid)` y `extensions.hmac(text,text,text)`.
4. En el esquema remoto, `staff` incluye `id`, `sucursal_id`, `tenant_id`, `pin_hash`, rol, vistas y estado. Tiene un trigger `set_operational_tenant()` y los guards de plan/vistas, por lo que la función de alta debe conservarlos al omitir la escritura directa de `tenant_id`.
5. Antes de aplicar la nueva migración, existen las firmas antiguas de `staff_login(p_pin text, p_sucursal_slug text)`, `saas_staff_crear(..., p_views text[])`, `saas_jefe_garzon_crear(p_sucursal,p_nombre,p_pin)` y su wrapper por slug. `staff_login` y el wrapper slug tienen ejecución `anon` habilitada actualmente; la migración nueva reemplaza/revoca el contrato de login con la autorización RUT+PIN explícita.
6. `staff_sessions` requiere sucursal y tenant; el trigger `set_operational_tenant()` deriva el tenant desde el personal/sucursal al insertar la sesión. La versión local de login conserva esos campos del contrato y el trigger.
7. La RPC remota `saas_staff_crear` impide reutilizar el mismo PIN dentro de una sucursal. La migración local conserva ese guard y también preserva `service_role` para las firmas de administración/prueba, sin concederlo a `anon` en los RPC administrativos.

## Decisión de seguridad

No se aplicó migración, no se inició sesión de garzón/encargado, no se usaron datos de prueba, no se modificaron pagos ni credenciales DevTeam. El proyecto único no fue confirmado como staging y no existe branch seguro; una migración de acceso o E2E financiero allí tendría efectos reales. Para cerrar esa fase hace falta un ambiente de staging confirmado (o aprobación explícita y preparación de un branch con su costo conocido) y fixtures QA ficticias.
