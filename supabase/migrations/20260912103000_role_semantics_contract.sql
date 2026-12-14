-- Contrato semántico de roles.
-- superadmin = plataforma; dueno = cliente/tenant; operador = operación SaaS.
-- saas_es_admin se conserva como alias compatible, pero no debe usarse en código nuevo.
begin;

create or replace function public.saas_es_tenant_admin(_uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$ select public.saas_mi_rol(_uid) = 'dueno' $$;

create or replace function public.saas_es_platform_superadmin(_uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$ select public.saas_es_superadmin(_uid) $$;

create or replace function public.saas_es_admin(_uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.saas_es_tenant_admin(_uid) or public.saas_es_platform_superadmin(_uid)
$$;

comment on function public.saas_es_admin(uuid) is
  'LEGACY COMPATIBILITY ALIAS. Para código nuevo usar saas_es_tenant_admin o saas_es_platform_superadmin.';
comment on function public.saas_es_tenant_admin(uuid) is
  'Dueño/admin de cliente: sólo administra su tenant y sucursales asignadas.';
comment on function public.saas_es_platform_superadmin(uuid) is
  'Equipo global de plataforma: allowlist explícita de superadmins.';

revoke all on function public.saas_es_tenant_admin(uuid) from public;
grant execute on function public.saas_es_tenant_admin(uuid) to authenticated, service_role;
revoke all on function public.saas_es_platform_superadmin(uuid) from public;
grant execute on function public.saas_es_platform_superadmin(uuid) to authenticated, service_role;

commit;
