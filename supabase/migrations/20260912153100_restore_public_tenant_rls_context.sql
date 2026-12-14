-- Las tablas operativas usan tenant_rls_can_access() como frontera adicional.
-- La carta pública sólo necesita ejecutar este predicado booleano; no concede
-- lectura directa y mantiene el filtro por sucursal/tenant.
revoke all on function public.tenant_rls_can_access(uuid) from public;
grant execute on function public.tenant_rls_can_access(uuid) to anon, authenticated, service_role;
