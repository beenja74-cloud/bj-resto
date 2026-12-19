-- El superadmin opera la sucursal elegida explícitamente, incluso si existe
-- una sesión de personal antigua en el mismo navegador.
create or replace function public.pos_actor_sucursal()
returns uuid
language plpgsql
stable security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v record;
  v_suc uuid;
begin
  -- La selección explícita de sucursal tiene prioridad sólo para superadmin.
  -- Se valida por slug y estado activo antes de usarla como contexto operativo.
  if auth.uid() is not null and public.saas_es_superadmin() then
    select s.id into v_suc
      from public.saas_sucursales s
     where s.slug = public.pos_request_sucursal()
       and s.activa
     limit 1;
    if v_suc is not null then return v_suc; end if;
  end if;

  begin
    select * into v from public.pos_try_session(public.pos_request_token());
    if found and v.staff_id is not null then
      select s.sucursal_id into v_suc from public.staff s where s.id = v.staff_id;
      if v_suc is not null then return v_suc; end if;
    end if;
  exception when others then
    v_suc := null;
  end;

  if auth.uid() is not null then
    select u.sucursal_id into v_suc
      from public.saas_usuario_sucursal u
     where u.user_id = auth.uid();
    if v_suc is not null then return v_suc; end if;

    if public.saas_es_admin() then
      select s.id into v_suc
        from public.saas_sucursales s
       where s.slug = public.pos_request_sucursal()
       limit 1;
      if v_suc is not null then return v_suc; end if;
    end if;
  end if;

  return (select c.sucursal_id from public.saas_config c where c.id);
end;
$$;

revoke all on function public.pos_actor_sucursal() from public;
grant execute on function public.pos_actor_sucursal() to anon, authenticated, service_role;
