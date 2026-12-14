-- Localizar al personal por RUT antes de pedir el PIN, sin guardar el RUT en claro.
-- El secreto HMAC vive en Supabase Vault; sólo funciones SECURITY DEFINER lo consultan.

begin;

-- Clave independiente para el índice privado de RUT. El nombre es fijo; el secreto
-- se genera una sola vez durante la migración y nunca se escribe en el repositorio.
do $do$
begin
  if not exists (
    select 1 from vault.secrets where name = 'bjresto-staff-rut-hmac-v1'
  ) then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'bjresto-staff-rut-hmac-v1',
      'Clave HMAC para localizar RUT de personal; no almacenar RUT en claro',
      null
    );
  end if;
end
$do$;

create or replace function public.staff_rut_canonical(p_rut text)
returns text
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_raw text := upper(btrim(coalesce(p_rut, '')));
  v_compact text;
  v_body text;
  v_dv text;
  v_sum integer := 0;
  v_factor integer := 2;
  v_remainder integer;
  v_i integer;
begin
  if v_raw = '' or length(v_raw) > 32 or v_raw !~ '^[0-9K[:space:].-]+$' then return null; end if;
  v_compact := regexp_replace(v_raw, '[[:space:].-]', '', 'g');
  if v_compact !~ '^[0-9]{1,8}[0-9K]$' then return null; end if;
  v_body := regexp_replace(left(v_compact, length(v_compact) - 1), '^0+', '');
  if v_body = '' then return null; end if;
  v_dv := right(v_compact, 1);

  for v_i in reverse length(v_body)..1 loop
    v_sum := v_sum + substring(v_body from v_i for 1)::integer * v_factor;
    v_factor := case when v_factor = 7 then 2 else v_factor + 1 end;
  end loop;

  v_remainder := 11 - (v_sum % 11);
  if v_remainder = 11 then
    v_dv := '0';
  elsif v_remainder = 10 then
    v_dv := 'K';
  else
    v_dv := v_remainder::text;
  end if;
  if right(v_compact, 1) <> v_dv then return null; end if;
  return v_body || '-' || v_dv;
end;
$$;
revoke all on function public.staff_rut_canonical(text) from public, anon, authenticated;

create or replace function public.staff_rut_hash(p_rut text)
returns bytea
language plpgsql
stable
security definer
set search_path = public, extensions, vault, pg_temp
as $$
declare
  v_canonical text := public.staff_rut_canonical(p_rut);
  v_key text;
begin
  if v_canonical is null then raise exception 'RUT_INVALIDO' using errcode = '22023'; end if;
  select s.decrypted_secret into v_key
    from vault.decrypted_secrets s
   where s.name = 'bjresto-staff-rut-hmac-v1'
   limit 1;
  if v_key is null then raise exception 'RUT_NO_DISPONIBLE' using errcode = '55000'; end if;
  return extensions.hmac(v_canonical, v_key, 'sha256');
end;
$$;
revoke all on function public.staff_rut_hash(text) from public, anon, authenticated;

-- Relación privada: no almacena RUT legible y sólo la sucursal del empleado
-- puede coincidir con su índice HMAC. La FK compuesta sigue movimientos de sucursal.
create unique index if not exists staff_id_sucursal_rut_uq
  on public.staff (id, sucursal_id);

create table if not exists public.staff_rut_private (
  staff_id uuid primary key,
  sucursal_id uuid not null,
  rut_hmac bytea not null,
  created_at timestamptz not null default now(),
  constraint staff_rut_private_staff_branch_fk
    foreign key (staff_id, sucursal_id)
    references public.staff (id, sucursal_id)
    on update cascade on delete cascade,
  constraint staff_rut_private_branch_rut_uq unique (sucursal_id, rut_hmac)
);
alter table public.staff_rut_private enable row level security;
alter table public.staff_rut_private force row level security;
revoke all on public.staff_rut_private from public, anon, authenticated;
grant all on public.staff_rut_private to service_role;
create policy staff_rut_private_deny_client
  on public.staff_rut_private for all to anon, authenticated
  using (false) with check (false);

-- La lista administrativa sólo informa si el RUT está asignado; nunca lo devuelve.
drop function if exists public.saas_staff_listar(uuid);
create function public.saas_staff_listar(p_sucursal uuid)
returns table (
  id uuid,
  name text,
  role public.app_role,
  views text[],
  active boolean,
  tiene_pin boolean,
  rut_configurado boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
begin
  perform public.saas_exige_sucursal(p_sucursal);
  return query
    select s.id, s.name, s.role, coalesce(s.views, '{}'::text[]), s.active,
           (s.pin_hash is not null), (r.staff_id is not null), s.created_at
      from public.staff s
      left join public.staff_rut_private r on r.staff_id = s.id
     where s.sucursal_id = p_sucursal
     order by s.role::text, s.name;
end;
$$;
revoke all on function public.saas_staff_listar(uuid) from public, anon;
grant execute on function public.saas_staff_listar(uuid) to authenticated, service_role;

-- Rate limit independiente para impedir enumeración de RUT/locales. No guarda
-- el identificador consultado: sólo origen, equipo, propósito y resultado.
create table if not exists public.staff_identity_attempts (
  id uuid primary key default gen_random_uuid(),
  purpose text not null check (purpose = 'lookup'),
  success boolean not null,
  ip text,
  device_id text,
  created_at timestamptz not null default now()
);
create index if not exists staff_identity_attempts_device_idx
  on public.staff_identity_attempts (device_id, created_at desc);
create index if not exists staff_identity_attempts_ip_idx
  on public.staff_identity_attempts (ip, created_at desc);
create index if not exists staff_identity_attempts_created_idx
  on public.staff_identity_attempts (created_at);
alter table public.staff_identity_attempts enable row level security;
alter table public.staff_identity_attempts force row level security;
revoke all on public.staff_identity_attempts from public, anon, authenticated;
grant all on public.staff_identity_attempts to service_role;
create policy staff_identity_attempts_deny_client
  on public.staff_identity_attempts for all to anon, authenticated
  using (false) with check (false);

-- Devuelve sólo los locales asociados al RUT; nunca nombre, rol, PIN ni valor del RUT.
-- Intentos fallidos comparten el contador del login POS y no guardan PII en claro.
create or replace function public.staff_rut_localizar(p_rut text)
returns table (sucursal_slug text, sucursal_nombre text)
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_ip text := public.pos_request_ip();
  v_device text := public.pos_request_device();
  v_canonical text := public.staff_rut_canonical(p_rut);
  v_hash bytea;
  v_device_attempts integer;
  v_ip_fails integer;
  v_rows integer;
begin
  if v_ip is null then raise exception 'RUT_NO_DISPONIBLE' using errcode = '55000'; end if;

  delete from public.staff_identity_attempts
   where created_at < now() - interval '30 days';

  select count(*) into v_device_attempts
    from public.staff_identity_attempts a
   where a.created_at > now() - interval '15 minutes'
     and v_device is not null and a.device_id = v_device;
  if v_device_attempts >= 30 then raise exception 'RUT_BLOQUEADO' using errcode = '28000'; end if;

  select count(*) into v_ip_fails
    from public.staff_identity_attempts a
   where a.created_at > now() - interval '15 minutes'
     and v_ip is not null and a.ip = v_ip;
  if v_ip_fails >= 100 then raise exception 'RUT_BLOQUEADO' using errcode = '28000'; end if;

  if v_canonical is null then
    insert into public.staff_identity_attempts (purpose, success, ip, device_id)
    values ('lookup', false, v_ip, v_device);
    return;
  end if;
  v_hash := public.staff_rut_hash(v_canonical);

  return query
    select distinct br.slug, br.nombre
      from public.staff_rut_private r
      join public.staff s on s.id = r.staff_id and s.sucursal_id = r.sucursal_id
      join public.saas_sucursales br on br.id = s.sucursal_id
     where r.rut_hmac = v_hash
       and s.active is true
       and br.activa is true
       and br.archivada is false
     order by br.nombre, br.slug;
  get diagnostics v_rows = row_count;

  insert into public.staff_identity_attempts (purpose, success, ip, device_id)
  values ('lookup', v_rows > 0, v_ip, v_device);
end;
$$;
revoke all on function public.staff_rut_localizar(text) from public;
grant execute on function public.staff_rut_localizar(text) to anon, authenticated;

-- Administra el índice privado de RUT de un empleado existente. El RUT sólo viaja
-- como argumento HTTPS y no se devuelve al navegador ni se agrega a logs.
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
begin
  select s.sucursal_id into v_sucursal from public.staff s where s.id = p_staff;
  if v_sucursal is null then raise exception 'No encontramos a esa persona'; end if;
  perform public.saas_exige_sucursal(v_sucursal);
  if v_canonical is null then raise exception 'RUT_INVALIDO' using errcode = '22023'; end if;
  v_hash := public.staff_rut_hash(v_canonical);
  insert into public.staff_rut_private (staff_id, sucursal_id, rut_hmac)
  values (p_staff, v_sucursal, v_hash)
  on conflict (staff_id) do update set rut_hmac = excluded.rut_hmac, sucursal_id = excluded.sucursal_id;
exception when unique_violation then
  raise exception 'RUT_YA_ASIGNADO_EN_SUCURSAL' using errcode = '23505';
end;
$$;
revoke all on function public.saas_staff_rut_guardar(uuid, text) from public, anon;
grant execute on function public.saas_staff_rut_guardar(uuid, text) to authenticated, service_role;

-- Altas de equipo: requieren RUT válido junto con PIN; sólo el HMAC se persiste.
drop function if exists public.saas_staff_crear(uuid, text, public.app_role, text, text[]);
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
begin
  perform public.saas_exige_sucursal(p_sucursal);
  if coalesce(trim(p_nombre), '') = '' then raise exception 'El nombre no puede quedar vacío'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{6,8}$' then raise exception 'El PIN debe tener entre 6 y 8 dígitos'; end if;
  if v_canonical is null then raise exception 'RUT_INVALIDO' using errcode = '22023'; end if;
  v_hash := public.staff_rut_hash(v_canonical);

  if exists (
    select 1 from public.staff s
     where s.sucursal_id = p_sucursal
       and s.pin_hash is not null
       and s.pin_hash = extensions.crypt(p_pin, s.pin_hash)
  ) then
    raise exception 'Ese PIN ya está en uso en esta sucursal';
  end if;

  insert into public.staff (name, role, views, active, pin_hash, sucursal_id)
  values (
    trim(p_nombre), p_rol, coalesce(p_views, '{}'::text[]), true,
    extensions.crypt(p_pin, extensions.gen_salt('bf')), p_sucursal
  ) returning id into v_id;

  insert into public.staff_rut_private (staff_id, sucursal_id, rut_hmac)
  values (v_id, p_sucursal, v_hash);
  return v_id;
exception when unique_violation then
  raise exception 'RUT_YA_ASIGNADO_EN_SUCURSAL' using errcode = '23505';
end;
$$;
revoke all on function public.saas_staff_crear(uuid, text, public.app_role, text, text, text[]) from public, anon;
grant execute on function public.saas_staff_crear(uuid, text, public.app_role, text, text, text[]) to authenticated, service_role;

-- Alta rápida de garzones conserva el control de rol, plan y sucursal vigente.
drop function if exists public.saas_jefe_garzon_crear(uuid, text, text);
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
begin
  if not coalesce(public.pos_session_can_view_any(array['admin']), false)
     or not coalesce(public.tenant_rls_can_access(p_sucursal), false) then
    raise exception 'SIN_PERMISO' using errcode = '42501';
  end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'El nombre no puede quedar vacío'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{6,8}$' then raise exception 'El PIN debe tener entre 6 y 8 dígitos'; end if;
  if v_canonical is null then raise exception 'RUT_INVALIDO' using errcode = '22023'; end if;
  v_hash := public.staff_rut_hash(v_canonical);
  select lower(coalesce(plan, '')) into v_plan from public.saas_sucursales where id = p_sucursal;
  if v_plan in ('basico', 'basic') and
     (select count(*) from public.staff where sucursal_id = p_sucursal and role = 'garzon' and active) >= 2 then
    raise exception 'LIMITE_GARZONES_BASIC: solicita más garzones por soporte';
  end if;
  if exists (
    select 1 from public.staff s
     where s.sucursal_id = p_sucursal and s.pin_hash is not null
       and s.pin_hash = extensions.crypt(p_pin, s.pin_hash)
  ) then
    raise exception 'Ese PIN ya está en uso en esta sucursal';
  end if;
  insert into public.staff (name, role, views, active, pin_hash, sucursal_id)
  values (trim(p_nombre), 'garzon', array['mesas','caja_propia','carta','propinas','premios'], true,
          extensions.crypt(p_pin, extensions.gen_salt('bf')), p_sucursal)
  returning id into v_id;
  insert into public.staff_rut_private (staff_id, sucursal_id, rut_hmac)
  values (v_id, p_sucursal, v_hash);
  return v_id;
exception when unique_violation then
  raise exception 'RUT_YA_ASIGNADO_EN_SUCURSAL' using errcode = '23505';
end;
$$;
revoke all on function public.saas_jefe_garzon_crear(uuid, text, text, text) from public, anon;
grant execute on function public.saas_jefe_garzon_crear(uuid, text, text, text) to authenticated, service_role;

drop function if exists public.saas_jefe_garzon_crear_slug(text, text, text);
create or replace function public.saas_jefe_garzon_crear_slug(
  p_slug text,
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
  v_sucursal uuid;
begin
  select id into v_sucursal from public.saas_sucursales where slug = trim(p_slug) limit 1;
  if v_sucursal is null then raise exception 'SUCURSAL_NO_ENCONTRADA'; end if;
  return public.saas_jefe_garzon_crear(v_sucursal, p_nombre, p_pin, p_rut);
end;
$$;
revoke all on function public.saas_jefe_garzon_crear_slug(text, text, text, text) from public;
grant execute on function public.saas_jefe_garzon_crear_slug(text, text, text, text) to anon, authenticated, service_role;

-- El RUT no es una credencial: se exige PIN y local explícito para emitir sesión.
drop function if exists public.staff_login(text, text);
drop function if exists public.staff_login(text);
create or replace function public.staff_login(
  p_rut text,
  p_pin text,
  p_sucursal_slug text default null
)
returns table (
  token text,
  expires_at timestamptz,
  id uuid,
  name text,
  role public.app_role,
  views text[],
  sucursal_slug text,
  sucursal_nombre text,
  error_code text
)
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_ip text := public.pos_request_ip();
  v_device text := public.pos_request_device();
  v_fingerprint text := public.pos_hash_token(coalesce(p_pin, ''));
  v_fails integer;
  v_ip_fails integer;
  v_staff public.staff;
  v_branch public.saas_sucursales;
  v_token text;
  v_expires timestamptz := now() + interval '12 hours';
  v_slug text := nullif(trim(p_sucursal_slug), '');
  v_canonical text := public.staff_rut_canonical(p_rut);
  v_hash bytea;
begin
  select count(*) into v_fails
    from public.staff_login_attempts a
   where not a.success and a.created_at > now() - interval '15 minutes'
     and (case when v_device is not null then a.device_id = v_device
          else coalesce(a.ip, '') = coalesce(v_ip, '') and a.pin_fingerprint = v_fingerprint end);
  if v_fails >= 5 then
    error_code := 'BLOQUEADO';
    return next;
    return;
  end if;

  select count(*) into v_ip_fails
    from public.staff_login_attempts a
   where not a.success and a.created_at > now() - interval '15 minutes'
     and coalesce(a.ip, '') = coalesce(v_ip, '');
  if v_ip_fails >= 50 then
    error_code := 'BLOQUEADO';
    return next;
    return;
  end if;

  if v_canonical is null or p_pin !~ '^[0-9]{6,8}$' or v_slug is null then
    insert into public.staff_login_attempts (staff_id, success, ip, device_id, pin_fingerprint)
    values (null, false, v_ip, v_device, v_fingerprint);
    error_code := 'PIN_INVALIDO';
    return next;
    return;
  end if;
  v_hash := public.staff_rut_hash(v_canonical);

  select s.* into v_staff
    from public.staff s
    join public.staff_rut_private r on r.staff_id = s.id and r.sucursal_id = s.sucursal_id
    join public.saas_sucursales br on br.id = s.sucursal_id
   where s.active is true
     and s.pin_hash is not null
     and s.pin_hash = extensions.crypt(p_pin, s.pin_hash)
     and r.rut_hmac = v_hash
     and br.slug = v_slug
     and br.activa is true
     and br.archivada is false
   order by s.created_at, s.id
   limit 1;

  if not found then
    insert into public.staff_login_attempts (staff_id, success, ip, device_id, pin_fingerprint)
    values (null, false, v_ip, v_device, v_fingerprint);
    error_code := 'PIN_INVALIDO';
    return next;
    return;
  end if;

  select br.* into v_branch from public.saas_sucursales br where br.id = v_staff.sucursal_id;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.staff_sessions (staff_id, token_hash, expires_at, created_ip)
  values (v_staff.id, public.pos_hash_token(v_token), v_expires, v_ip);
  insert into public.staff_login_attempts (staff_id, success, ip, device_id, pin_fingerprint)
  values (v_staff.id, true, v_ip, v_device, v_fingerprint);
  delete from public.staff_login_attempts a
   where not a.success and a.created_at > now() - interval '15 minutes'
     and v_device is not null and a.device_id = v_device;

  token := v_token;
  expires_at := v_expires;
  id := v_staff.id;
  name := v_staff.name;
  role := v_staff.role;
  views := v_staff.views;
  sucursal_slug := v_branch.slug;
  sucursal_nombre := v_branch.nombre;
  error_code := null;
  return next;
end;
$$;
revoke all on function public.staff_login(text, text, text) from public;
grant execute on function public.staff_login(text, text, text) to anon, authenticated;
grant execute on function public.staff_login(text, text, text) to service_role;

notify pgrst, 'reload schema';

commit;
