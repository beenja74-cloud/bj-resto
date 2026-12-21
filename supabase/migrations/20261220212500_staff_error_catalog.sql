-- Catálogo estable de errores de negocio del CRUD de personal.
-- Los códigos se devuelven en error.message; el detalle no contiene RUT en claro.
begin;

create table if not exists public.staff_error_catalog (
  code text primary key,
  category text not null check (category in ('validacion', 'autorizacion', 'conflicto', 'estado', 'interno')),
  user_message text not null,
  retryable boolean not null default false,
  active boolean not null default true
);

insert into public.staff_error_catalog (code, category, user_message, retryable)
values
  ('RUT_INVALIDO', 'validacion', 'El RUT no es válido.', false),
  ('RUT_YA_ASIGNADO_EN_SUCURSAL', 'conflicto', 'El RUT ya está asignado en esta sucursal.', false),
  ('PIN_YA_ASIGNADO_EN_SUCURSAL', 'conflicto', 'El PIN ya está en uso en esta sucursal.', false),
  ('PERSONAL_NO_ENCONTRADO', 'estado', 'No encontramos a ese integrante del personal.', false),
  ('SUCURSAL_NO_ENCONTRADA', 'estado', 'La sucursal no existe o no está disponible.', false),
  ('SIN_PERMISO_SUCURSAL', 'autorizacion', 'No tienes permiso para operar en esta sucursal.', false),
  ('PERSONAL_NO_PUEDE_CRUZAR_TENANT', 'autorizacion', 'El personal no puede cruzar de tenant.', false),
  ('ERROR_CONCURRENCIA', 'interno', 'La operación coincidió con otra actualización. Intenta nuevamente.', true)
on conflict (code) do update
set category = excluded.category,
    user_message = excluded.user_message,
    retryable = excluded.retryable,
    active = true;

alter table public.staff_error_catalog enable row level security;
alter table public.staff_error_catalog force row level security;
revoke all on public.staff_error_catalog from public, anon, authenticated;
grant all on public.staff_error_catalog to service_role;

drop policy if exists staff_error_catalog_deny_client on public.staff_error_catalog;
create policy staff_error_catalog_deny_client
  on public.staff_error_catalog for all to anon, authenticated
  using (false) with check (false);

create or replace function public.staff_error_raise(p_code text, p_detail text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_exists boolean;
begin
  select exists (
    select 1 from public.staff_error_catalog
     where code = p_code and active
  ) into v_exists;

  if not v_exists then
    raise exception using
      errcode = 'P0001',
      message = 'ERROR_NO_CATALOGADO',
      detail = p_code;
  end if;

  raise exception using
    errcode = 'P0001',
    message = p_code,
    detail = nullif(p_detail, '');
end;
$$;
revoke all on function public.staff_error_raise(text, text) from public, anon, authenticated;
grant execute on function public.staff_error_raise(text, text) to service_role;

-- Sólo el conflicto de la restricción del RUT se traduce a RUT_YA_ASIGNADO.
-- Los demás unique_violation vuelven a subir con su causa real.
create or replace function public.saas_staff_rut_guardar(p_staff uuid, p_rut text)
returns void
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_sucursal uuid;
  v_canonical text := public.staff_rut_canonical(p_rut);
  v_hash bytea;
  v_constraint text;
begin
  select s.sucursal_id into v_sucursal
    from public.staff s
   where s.id = p_staff;
  if v_sucursal is null then
    perform public.staff_error_raise('PERSONAL_NO_ENCONTRADO');
  end if;
  perform public.saas_exige_sucursal(v_sucursal);
  if v_canonical is null then
    perform public.staff_error_raise('RUT_INVALIDO');
  end if;
  v_hash := public.staff_rut_hash(v_canonical);

  -- Evita carreras entre dos altas/asignaciones del mismo RUT en la sucursal.
  perform pg_advisory_xact_lock(
    hashtextextended(v_sucursal::text || ':' || encode(v_hash, 'hex'), 0)
  );

  insert into public.staff_rut_private (staff_id, sucursal_id, rut_hmac)
  values (p_staff, v_sucursal, v_hash)
  on conflict (staff_id) do update
    set rut_hmac = excluded.rut_hmac,
        sucursal_id = excluded.sucursal_id;
exception
  when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'staff_rut_private_branch_rut_uq' then
      perform public.staff_error_raise('RUT_YA_ASIGNADO_EN_SUCURSAL');
    end if;
    raise;
end;
$$;
revoke all on function public.saas_staff_rut_guardar(uuid, text) from public, anon;
grant execute on function public.saas_staff_rut_guardar(uuid, text) to authenticated, service_role;

create or replace function public.saas_staff_crear(
  p_sucursal uuid,
  p_nombre text,
  p_rol public.app_role,
  p_pin text,
  p_rut text,
  p_views text[] default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_id uuid;
  v_canonical text := public.staff_rut_canonical(p_rut);
  v_hash bytea;
  v_constraint text;
begin
  perform public.saas_exige_sucursal(p_sucursal);
  if coalesce(trim(p_nombre), '') = '' then
    raise exception 'El nombre no puede quedar vacío' using errcode = '22023';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{6,8}$' then
    raise exception 'El PIN debe tener entre 6 y 8 dígitos' using errcode = '22023';
  end if;
  if v_canonical is null then
    perform public.staff_error_raise('RUT_INVALIDO');
  end if;
  v_hash := public.staff_rut_hash(v_canonical);

  perform pg_advisory_xact_lock(
    hashtextextended(p_sucursal::text || ':' || encode(v_hash, 'hex'), 0)
  );

  if exists (
    select 1 from public.staff s
     where s.sucursal_id = p_sucursal
       and s.pin_hash is not null
       and s.pin_hash = extensions.crypt(p_pin, s.pin_hash)
  ) then
    perform public.staff_error_raise('PIN_YA_ASIGNADO_EN_SUCURSAL');
  end if;

  insert into public.staff (name, role, views, active, pin_hash, sucursal_id)
  values (
    trim(p_nombre), p_rol, coalesce(p_views, '{}'::text[]), true,
    extensions.crypt(p_pin, extensions.gen_salt('bf')), p_sucursal
  ) returning id into v_id;

  insert into public.staff_rut_private (staff_id, sucursal_id, rut_hmac)
  values (v_id, p_sucursal, v_hash);
  return v_id;
exception
  when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'staff_rut_private_branch_rut_uq' then
      perform public.staff_error_raise('RUT_YA_ASIGNADO_EN_SUCURSAL');
    end if;
    raise;
end;
$$;
revoke all on function public.saas_staff_crear(uuid, text, public.app_role, text, text, text[]) from public, anon;
grant execute on function public.saas_staff_crear(uuid, text, public.app_role, text, text, text[]) to authenticated, service_role;

create or replace function public.saas_jefe_garzon_crear(
  p_sucursal uuid,
  p_nombre text,
  p_pin text,
  p_rut text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_id uuid;
  v_plan text;
  v_canonical text := public.staff_rut_canonical(p_rut);
  v_hash bytea;
  v_constraint text;
begin
  if not coalesce(public.pos_session_can_view_any(array['admin']), false)
     or not coalesce(public.tenant_rls_can_access(p_sucursal), false) then
    raise exception 'SIN_PERMISO' using errcode = '42501';
  end if;
  if coalesce(trim(p_nombre), '') = '' then
    raise exception 'El nombre no puede quedar vacío' using errcode = '22023';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{6,8}$' then
    raise exception 'El PIN debe tener entre 6 y 8 dígitos' using errcode = '22023';
  end if;
  if v_canonical is null then
    perform public.staff_error_raise('RUT_INVALIDO');
  end if;
  v_hash := public.staff_rut_hash(v_canonical);

  perform pg_advisory_xact_lock(
    hashtextextended(p_sucursal::text || ':' || encode(v_hash, 'hex'), 0)
  );

  select lower(coalesce(plan, '')) into v_plan
    from public.saas_sucursales where id = p_sucursal;
  if v_plan in ('basico', 'basic') and
     (select count(*) from public.staff
       where sucursal_id = p_sucursal and role = 'garzon' and active) >= 2 then
    raise exception 'LIMITE_GARZONES_BASIC: solicita más garzones por soporte';
  end if;
  if exists (
    select 1 from public.staff s
     where s.sucursal_id = p_sucursal
       and s.pin_hash is not null
       and s.pin_hash = extensions.crypt(p_pin, s.pin_hash)
  ) then
    perform public.staff_error_raise('PIN_YA_ASIGNADO_EN_SUCURSAL');
  end if;

  insert into public.staff (name, role, views, active, pin_hash, sucursal_id)
  values (trim(p_nombre), 'garzon', array['mesas','caja_propia','carta','propinas','premios'], true,
          extensions.crypt(p_pin, extensions.gen_salt('bf')), p_sucursal)
  returning id into v_id;
  insert into public.staff_rut_private (staff_id, sucursal_id, rut_hmac)
  values (v_id, p_sucursal, v_hash);
  return v_id;
exception
  when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'staff_rut_private_branch_rut_uq' then
      perform public.staff_error_raise('RUT_YA_ASIGNADO_EN_SUCURSAL');
    end if;
    raise;
end;
$$;
revoke all on function public.saas_jefe_garzon_crear(uuid, text, text, text) from public, anon;
grant execute on function public.saas_jefe_garzon_crear(uuid, text, text, text) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
