-- carta_theme_public evalúa si el usuario es dueño del tenant para permitir
-- su propia configuración; anon sólo necesita el resultado booleano false.
-- No se entrega acceso a cuentas ni a tablas privadas.
revoke all on function public.saas_es_tenant_admin(uuid) from public;
grant execute on function public.saas_es_tenant_admin(uuid) to anon, authenticated, service_role;
