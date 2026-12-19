-- Evita que una cuenta autenticada de administración caiga en el flujo de
-- sesión PIN y provoque el error interno "record v_actor is not assigned yet".
create or replace function public.pos_authorize(p_token text, p_action text)
returns table(staff_id uuid, name text, role public.app_role, views text[])
language plpgsql
stable security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v record;
  v_uid uuid := auth.uid();
begin
  select * into v from public.pos_actor(p_token);
  if not found then
    if public.pos_es_admin_autenticado() then
      return query
      select v_uid,
             coalesce((select u.email from auth.users u where u.id = v_uid), 'Administrador')::text,
             'admin'::public.app_role,
             array[
               'mesas','caja','caja_propia','cocina','inventario','inventario_ver',
               'menu','carta','propinas','premios','cortes','dashboard',
               'finanzas','impresoras','logs','equipo','admin'
             ]::text[];
      return;
    end if;
    raise exception 'SESION_INVALIDA: tu turno expiró o fue cerrado. Vuelve a ingresar con tu PIN.' using errcode = '28000';
  end if;
  if not public.pos_can(v.role, v.views, p_action) then
    raise exception 'PERMISO_DENEGADO: %', p_action using errcode = '42501';
  end if;
  if not public.pos_pertenece_a_sucursal(public.pos_sucursal_actual()) then
    raise exception 'SUCURSAL_NO_AUTORIZADA' using errcode = '42501';
  end if;
  staff_id := v.staff_id;
  name := v.name;
  role := v.role;
  views := v.views;
  return next;
end;
$$;

revoke all on function public.pos_authorize(text, text) from public;
grant execute on function public.pos_authorize(text, text) to anon, authenticated, service_role;
