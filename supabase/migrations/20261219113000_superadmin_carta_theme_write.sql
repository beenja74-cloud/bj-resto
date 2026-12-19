-- Permite al superadmin de plataforma guardar la identidad de carta de la
-- sucursal seleccionada, incluso cuando no existe un contexto POS operativo.
-- No habilita escritura anónima ni acceso entre tenants para otros usuarios.

create or replace function public.pos_puede_editar_salon()
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v boolean := false;
begin
  -- El superadmin de plataforma no depende de una asignación o sesión POS.
  if auth.uid() is not null and public.saas_es_superadmin(auth.uid()) then
    return true;
  end if;

  -- Para el resto, se exige un contexto operativo válido.
  if public.pos_local_de_trabajo() is null then
    return false;
  end if;

  if public.pos_session_can_view_any(array['admin']) then
    return true;
  end if;

  if to_regprocedure('public.saas_es_admin(uuid)') is not null then
    execute 'select public.saas_es_admin(auth.uid())' into v;
    if coalesce(v, false) then return true; end if;
  elsif to_regprocedure('public.saas_es_admin()') is not null then
    execute 'select public.saas_es_admin()' into v;
    if coalesce(v, false) then return true; end if;
  end if;

  if to_regprocedure('public.saas_es_dueno(uuid)') is not null then
    execute 'select public.saas_es_dueno(auth.uid())' into v;
    if coalesce(v, false) then return true; end if;
  elsif to_regprocedure('public.saas_es_dueno()') is not null then
    execute 'select public.saas_es_dueno()' into v;
    if coalesce(v, false) then return true; end if;
  end if;

  if to_regprocedure('public.saas_es_desarrollador(uuid)') is not null then
    execute 'select public.saas_es_desarrollador(auth.uid())' into v;
    if coalesce(v, false) then return true; end if;
  elsif to_regprocedure('public.saas_es_desarrollador()') is not null then
    execute 'select public.saas_es_desarrollador()' into v;
    if coalesce(v, false) then return true; end if;
  end if;

  if auth.uid() is not null and to_regclass('public.user_roles') is not null
     and public.has_role(auth.uid(), 'admin') then
    return true;
  end if;

  return false;
end;
$$;

revoke all on function public.pos_puede_editar_salon() from public;
grant execute on function public.pos_puede_editar_salon() to anon, authenticated, service_role;

create or replace function public.tenant_rls_can_access(p_sucursal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  select p_sucursal_id is not null
    and (
      (auth.uid() is not null and public.saas_es_superadmin(auth.uid()))
      or public.pos_pertenece_a_sucursal(p_sucursal_id)
    )
$$;

revoke all on function public.tenant_rls_can_access(uuid) from public;
grant execute on function public.tenant_rls_can_access(uuid) to anon, authenticated, service_role;

comment on function public.pos_puede_editar_salon() is
  'Permite editar el salón al superadmin de plataforma y a usuarios POS/SaaS autorizados con contexto operativo.';

comment on function public.tenant_rls_can_access(uuid) is
  'Frontera RLS por sucursal; el superadmin autenticado puede operar la sucursal seleccionada sin abrir acceso anónimo.';
