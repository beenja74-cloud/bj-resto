-- Respeta la sucursal SaaS explícitamente seleccionada cuando el usuario
-- tiene permiso sobre ella; la sesión POS de personal sigue anclada primero
-- a la sucursal asignada al token para impedir cambios de sucursal por header.
begin;

create or replace function public.pos_actor_sucursal()
returns uuid
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v_session record;
  v_sucursal uuid;
  v_slug text;
begin
  begin
    select * into v_session from public.pos_try_session(public.pos_request_token());
    if found and v_session.staff_id is not null then
      select s.sucursal_id into v_sucursal from public.staff s where s.id = v_session.staff_id;
      if v_sucursal is not null then return v_sucursal; end if;
    end if;
  exception when others then
    v_sucursal := null;
  end;

  if auth.uid() is not null then
    -- La selección explícita precede al local predeterminado sólo después
    -- de validar superadmin o membresía de administración para ese local.
    v_slug := public.pos_request_sucursal();
    if v_slug is not null then
      select s.id into v_sucursal
        from public.saas_sucursales s
       where s.slug = v_slug
       limit 1;
      if v_sucursal is not null and (
        public.saas_es_superadmin(auth.uid())
        or public.saas_puede_administrar_sucursal(v_sucursal, auth.uid())
      ) then
        return v_sucursal;
      end if;
    end if;

    select u.sucursal_id into v_sucursal
      from public.saas_usuario_sucursal u
     where u.user_id = auth.uid();
    if v_sucursal is not null then return v_sucursal; end if;
  end if;

  return (select c.sucursal_id from public.saas_config c where c.id);
end;
$function$;

commit;
