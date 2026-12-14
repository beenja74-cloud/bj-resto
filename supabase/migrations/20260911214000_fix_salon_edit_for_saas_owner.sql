-- ============================================================================
-- Corrección: el equipo SaaS debe poder administrar sectores y mesas del local
-- seleccionado.
--
-- La instalación actual expone saas_es_admin(uuid) y saas_es_dueno(uuid) con
-- argumento por defecto. La comprobación anterior buscaba únicamente una
-- firma sin argumentos mediante to_regprocedure('...()'), por lo que no
-- reconocía correctamente a la cuenta de desarrollo.
-- ============================================================================

create or replace function public.pos_puede_editar_salon()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v boolean := false;
begin
  -- Turno con permiso de administración (PIN de jefe o encargado con vista admin).
  if public.pos_session_can_view_any(array['admin']) then
    return true;
  end if;

  -- Equipo SaaS: la firma canónica recibe el UUID aunque tenga valor por defecto.
  if to_regprocedure('public.saas_es_admin(uuid)') is not null then
    execute 'select public.saas_es_admin(auth.uid())' into v;
    if coalesce(v, false) then
      return true;
    end if;
  end if;

  -- Compatibilidad con instalaciones que aún sólo exponen saas_es_dueno(uuid).
  if to_regprocedure('public.saas_es_dueno(uuid)') is not null then
    execute 'select public.saas_es_dueno(auth.uid())' into v;
    if coalesce(v, false) then
      return true;
    end if;
  end if;

  -- Jefe de local con cuenta iniciada.
  if auth.uid() is not null and to_regclass('public.user_roles') is not null then
    select exists (
      select 1 from public.user_roles ur
       where ur.user_id = auth.uid() and ur.role::text = 'admin'
    ) into v;
    if coalesce(v, false) then
      return true;
    end if;
  end if;

  return false;
end;
$$;

revoke all on function public.pos_puede_editar_salon() from public;
grant execute on function public.pos_puede_editar_salon() to anon, authenticated, service_role;

comment on function public.pos_puede_editar_salon() is
  'Permite administrar sectores y mesas a jefes, encargados con admin y equipo SaaS autenticado.';
