-- Corrige el aislamiento de sucursal de la RPC usada por endpoints server-side.
-- No se aplica automáticamente: requiere staging y revisión de cambio.
create or replace function public.pos_api_contexto(
  p_token text,
  p_sucursal text default null,
  p_action text default 'ver'
)
returns table(
  staff_id uuid,
  name text,
  role public.app_role,
  sucursal_id uuid,
  sucursal_slug text
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v record;
  s record;
begin
  select * into v from public.pos_authorize(p_token, p_action);

  if p_sucursal is not null then
    select id, slug, activa
      into s
      from public.saas_sucursales
     where slug = p_sucursal;
    if not found then
      raise exception 'LOCAL_INEXISTENTE' using errcode = '42501';
    end if;
    if s.activa is false then
      raise exception 'LOCAL_DESACTIVADO' using errcode = '42501';
    end if;
  else
    select id, slug, activa
      into s
      from public.saas_sucursales
     where id = public.pos_sucursal_actual();
    if not found or s.activa is false then
      raise exception 'SIN_LOCAL: selecciona una sucursal' using errcode = '42501';
    end if;
  end if;

  -- Un turno de personal sólo puede operar sobre su sucursal real. El slug
  -- recibido por el navegador sirve para seleccionar contexto, nunca para
  -- concederlo. El administrador autenticado sigue el flujo de plataforma.
  if not public.pos_es_admin_autenticado()
     and not exists (
       select 1
         from public.staff_sessions ss
         join public.staff st on st.id = ss.staff_id
        where ss.token_hash = public.pos_hash_token(p_token)
          and ss.staff_id = v.staff_id
          and ss.sucursal_id = s.id
          and st.sucursal_id = s.id
          and st.active
          and ss.revoked_at is null
          and ss.expires_at > now()
     ) then
    raise exception 'SUCURSAL_NO_AUTORIZADA' using errcode = '42501';
  end if;

  staff_id := v.staff_id;
  name := v.name;
  role := v.role;
  sucursal_id := s.id;
  sucursal_slug := s.slug;
  return next;
end;
$$;

revoke execute on function public.pos_api_contexto(text, text, text) from anon;
grant execute on function public.pos_api_contexto(text, text, text) to authenticated, service_role;
