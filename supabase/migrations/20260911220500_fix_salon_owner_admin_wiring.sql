-- ============================================================================
-- Cableado de permisos del salón: dueños de restaurante, admins y SaaS.
--
-- Algunas instalaciones tienen saas_es_admin/saas_es_dueno con firma uuid y
-- otras con firma sin argumentos. La comprobación anterior sólo contemplaba
-- una variante y podía dejar al dueño viendo el botón, pero rechazado por el
-- RPC. Esta versión soporta ambas firmas y siempre valida auth.uid().
-- ============================================================================

create or replace function public.pos_puede_editar_salon()
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v boolean := false;
begin
  -- Jefe de local o encargado de turno con sesión POS administrativa.
  if public.pos_session_can_view_any(array['admin']) then
    return true;
  end if;

  -- Equipo SaaS / dueño del software: aceptar ambas firmas históricas.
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

  -- Dueño del restaurante / jefe de local autenticado.
  if auth.uid() is not null and to_regclass('public.user_roles') is not null then
    if public.has_role(auth.uid(), 'admin') then
      return true;
    end if;
  end if;

  return false;
end;
$$;

revoke all on function public.pos_puede_editar_salon() from public;
grant execute on function public.pos_puede_editar_salon() to anon, authenticated, service_role;

comment on function public.pos_puede_editar_salon() is
  'Permite crear/eliminar mesas y sectores a jefes de local, admins POS y equipo SaaS autenticado.';
