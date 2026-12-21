-- CRUD canónico de personal: cada operación se identifica por staff.id y
-- cada mutación valida la sucursal/tenant antes de tocar datos.
-- La baja elimina también el índice privado de RUT para permitir recrear
-- correctamente a la persona en la misma sucursal.

begin;

create or replace function public.saas_staff_guardar(
  p_staff uuid,
  p_nombre text default null,
  p_rol public.app_role default null,
  p_views text[] default null,
  p_activo boolean default null
)
returns void
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_sucursal uuid;
begin
  select s.sucursal_id into v_sucursal
    from public.staff s
   where s.id = p_staff;
  if v_sucursal is null then
    raise exception 'PERSONAL_NO_ENCONTRADO' using errcode = 'P0002';
  end if;
  perform public.saas_exige_sucursal(v_sucursal);

  if p_nombre is not null and coalesce(btrim(p_nombre), '') = '' then
    raise exception 'El nombre no puede quedar vacío' using errcode = '22023';
  end if;

  update public.staff
     set name = case when p_nombre is null then name else left(btrim(p_nombre), 180) end,
         role = coalesce(p_rol, role),
         views = case when p_views is null then views else coalesce(p_views, '{}'::text[]) end,
         active = coalesce(p_activo, active)
   where id = p_staff and sucursal_id = v_sucursal;

  if not found then
    raise exception 'PERSONAL_NO_ENCONTRADO' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.saas_staff_pin(p_staff uuid, p_pin text)
returns void
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_sucursal uuid;
begin
  select s.sucursal_id into v_sucursal
    from public.staff s
   where s.id = p_staff;
  if v_sucursal is null then
    raise exception 'PERSONAL_NO_ENCONTRADO' using errcode = 'P0002';
  end if;
  perform public.saas_exige_sucursal(v_sucursal);

  if p_pin is null or p_pin !~ '^[0-9]{6,8}$' then
    raise exception 'El PIN debe tener entre 6 y 8 dígitos' using errcode = '22023';
  end if;
  if exists (
    select 1
      from public.staff s
     where s.id <> p_staff
       and s.sucursal_id = v_sucursal
       and s.pin_hash is not null
       and s.pin_hash = extensions.crypt(p_pin, s.pin_hash)
  ) then
    raise exception 'Ese PIN ya está en uso en esta sucursal' using errcode = '23505';
  end if;

  update public.staff
     set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf'))
   where id = p_staff and sucursal_id = v_sucursal;
  update public.staff_sessions
     set revoked_at = now()
   where staff_id = p_staff and revoked_at is null;
end;
$$;

create or replace function public.saas_staff_eliminar(p_staff uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_sucursal uuid;
begin
  select s.sucursal_id into v_sucursal
    from public.staff s
   where s.id = p_staff;
  if v_sucursal is null then
    raise exception 'PERSONAL_NO_ENCONTRADO' using errcode = 'P0002';
  end if;
  perform public.saas_exige_sucursal(v_sucursal);

  -- El orden es explícito: deja el CRUD reversible y no depende de que la
  -- FK privada haya quedado igual en una base actualizada parcialmente.
  delete from public.staff_sessions where staff_id = p_staff;
  delete from public.staff_login_attempts where staff_id = p_staff;
  delete from public.staff_rut_private where staff_id = p_staff;
  delete from public.staff where id = p_staff and sucursal_id = v_sucursal;

  if not found then
    raise exception 'PERSONAL_NO_ENCONTRADO' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.saas_staff_mover(p_staff uuid, p_sucursal uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_origen uuid;
  v_tenant uuid;
  v_destino_tenant uuid;
  v_rut_hmac bytea;
begin
  select s.sucursal_id into v_origen
    from public.staff s
   where s.id = p_staff;
  if v_origen is null then
    raise exception 'PERSONAL_NO_ENCONTRADO' using errcode = 'P0002';
  end if;
  perform public.saas_exige_sucursal(v_origen);
  perform public.saas_exige_sucursal(p_sucursal);

  select restaurante_id into v_tenant
    from public.saas_sucursales where id = v_origen;
  select restaurante_id into v_destino_tenant
    from public.saas_sucursales where id = p_sucursal;
  if v_tenant is null or v_destino_tenant is null or v_tenant is distinct from v_destino_tenant then
    raise exception 'PERSONAL_NO_PUEDE_CRUZAR_TENANT' using errcode = '42501';
  end if;
  if v_origen = p_sucursal then return; end if;

  select rut_hmac into v_rut_hmac
    from public.staff_rut_private
   where staff_id = p_staff and sucursal_id = v_origen;

  if v_rut_hmac is not null and exists (
    select 1 from public.staff_rut_private
     where sucursal_id = p_sucursal and rut_hmac = v_rut_hmac
  ) then
    raise exception 'RUT_YA_ASIGNADO_EN_SUCURSAL' using errcode = '23505';
  end if;

  -- Las sesiones están vinculadas a staff+sucursal; se eliminan antes del
  -- cambio de sucursal y no se arrastra una sesión al tenant de destino.
  delete from public.staff_sessions where staff_id = p_staff;
  delete from public.staff_rut_private where staff_id = p_staff;
  update public.staff
     set sucursal_id = p_sucursal
   where id = p_staff and sucursal_id = v_origen;
  if not found then
    raise exception 'PERSONAL_NO_ENCONTRADO' using errcode = 'P0002';
  end if;
  if v_rut_hmac is not null then
    insert into public.staff_rut_private (staff_id, sucursal_id, rut_hmac)
    values (p_staff, p_sucursal, v_rut_hmac);
  end if;
end;
$$;

revoke all on function public.saas_staff_guardar(uuid, text, public.app_role, text[], boolean) from public, anon;
revoke all on function public.saas_staff_pin(uuid, text) from public, anon;
revoke all on function public.saas_staff_eliminar(uuid) from public, anon;
revoke all on function public.saas_staff_mover(uuid, uuid) from public, anon;
grant execute on function public.saas_staff_guardar(uuid, text, public.app_role, text[], boolean) to authenticated, service_role;
grant execute on function public.saas_staff_pin(uuid, text) to authenticated, service_role;
grant execute on function public.saas_staff_eliminar(uuid) to authenticated, service_role;
grant execute on function public.saas_staff_mover(uuid, uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
