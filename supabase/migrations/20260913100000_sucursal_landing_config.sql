/*
# Landing configurable por sucursal

Permite que cada cliente edite el contenido de su landing y decida si debe
mostrar navegación hacia otras sucursales. Los valores nulos mantienen el
contenido predeterminado para no romper instalaciones existentes.
*/

alter table public.saas_sucursales
  add column if not exists landing_titulo text,
  add column if not exists landing_bajada text,
  add column if not exists landing_insignia text,
  add column if not exists landing_tarjeta_titulo text,
  add column if not exists landing_tarjeta_bajada text,
  add column if not exists landing_fondo_url text,
  add column if not exists landing_fondo_color text,
  add column if not exists landing_mostrar_otros boolean not null default true;

alter table public.saas_sucursales
  drop constraint if exists saas_sucursales_landing_texto,
  drop constraint if exists saas_sucursales_landing_color;

alter table public.saas_sucursales
  add constraint saas_sucursales_landing_texto check (
    coalesce(length(landing_titulo), 0) <= 180
    and coalesce(length(landing_bajada), 0) <= 500
    and coalesce(length(landing_insignia), 0) <= 80
    and coalesce(length(landing_tarjeta_titulo), 0) <= 180
    and coalesce(length(landing_tarjeta_bajada), 0) <= 500
    and coalesce(length(landing_fondo_url), 0) <= 2048
  ),
  add constraint saas_sucursales_landing_color check (
    landing_fondo_color is null or landing_fondo_color ~ '^#[0-9A-Fa-f]{6}$'
  );

create or replace function public.saas_sucursal_landing_guardar(
  p_sucursal uuid,
  p_titulo text default null,
  p_bajada text default null,
  p_insignia text default null,
  p_tarjeta_titulo text default null,
  p_tarjeta_bajada text default null,
  p_fondo_url text default null,
  p_fondo_color text default null,
  p_mostrar_otros boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.saas_mi_rol() not in ('superadmin', 'dueno') then
    raise exception 'SIN_PERMISO';
  end if;
  if p_fondo_color is not null and p_fondo_color !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'COLOR_NO_VALIDO';
  end if;
  update public.saas_sucursales
     set landing_titulo = nullif(left(trim(coalesce(p_titulo, '')), 180), ''),
         landing_bajada = nullif(left(trim(coalesce(p_bajada, '')), 500), ''),
         landing_insignia = nullif(left(trim(coalesce(p_insignia, '')), 80), ''),
         landing_tarjeta_titulo = nullif(left(trim(coalesce(p_tarjeta_titulo, '')), 180), ''),
         landing_tarjeta_bajada = nullif(left(trim(coalesce(p_tarjeta_bajada, '')), 500), ''),
         landing_fondo_url = nullif(left(trim(coalesce(p_fondo_url, '')), 2048), ''),
         landing_fondo_color = nullif(trim(coalesce(p_fondo_color, '')), ''),
         landing_mostrar_otros = coalesce(p_mostrar_otros, true)
   where id = p_sucursal;
end;
$$;

revoke all on function public.saas_sucursal_landing_guardar(uuid,text,text,text,text,text,text,text,boolean) from public, anon;
grant execute on function public.saas_sucursal_landing_guardar(uuid,text,text,text,text,text,text,text,boolean) to authenticated;

-- Extiende la función pública existente sin confiar en parámetros del navegador.
drop function if exists public.saas_sucursales_publicas();
create function public.saas_sucursales_publicas()
returns table (
  slug text, nombre text, restaurante text, restaurante_id uuid, activa boolean,
  dia_pagado boolean, logo_url text, color text, direccion text, comuna text,
  portada_visible boolean, portada_orden integer, fuente_titulos text, fuente_texto text,
  landing_titulo text, landing_bajada text, landing_insignia text,
  landing_tarjeta_titulo text, landing_tarjeta_bajada text, landing_fondo_url text,
  landing_fondo_color text, landing_mostrar_otros boolean
)
language sql stable security definer set search_path = public
as $$
  select su.slug, su.nombre, r.nombre, r.id, su.activa,
         exists (select 1 from public.saas_dias d where d.sucursal_id = su.id and d.fecha = current_date),
         su.logo_url, su.color, su.direccion, su.comuna, su.portada_visible, su.portada_orden,
         su.fuente_titulos, su.fuente_texto, su.landing_titulo, su.landing_bajada,
         su.landing_insignia, su.landing_tarjeta_titulo, su.landing_tarjeta_bajada,
         su.landing_fondo_url, su.landing_fondo_color, su.landing_mostrar_otros
    from public.saas_sucursales su
    join public.saas_restaurantes r on r.id = su.restaurante_id
   order by su.portada_orden, r.nombre, su.nombre;
$$;
revoke all on function public.saas_sucursales_publicas() from public;
grant execute on function public.saas_sucursales_publicas() to anon, authenticated;

create or replace function public.saas_panel_json()
returns setof jsonb
language sql
security definer
set search_path = public
as $$
  select to_jsonb(p)
         || jsonb_build_object(
              'archivada', coalesce(s.archivada, false),
              'restaurante_archivado', coalesce(r.archivada, false),
              'fuente_titulos', s.fuente_titulos,
              'fuente_texto', s.fuente_texto,
              'landing_titulo', s.landing_titulo,
              'landing_bajada', s.landing_bajada,
              'landing_insignia', s.landing_insignia,
              'landing_tarjeta_titulo', s.landing_tarjeta_titulo,
              'landing_tarjeta_bajada', s.landing_tarjeta_bajada,
              'landing_fondo_url', s.landing_fondo_url,
              'landing_fondo_color', s.landing_fondo_color,
              'landing_mostrar_otros', s.landing_mostrar_otros
            )
    from public.saas_panel p
    join public.saas_sucursales s on s.id = p.id
    left join public.saas_restaurantes r on r.id = s.restaurante_id
   where public.saas_es_admin()
   order by p.restaurante, p.nombre;
$$;
revoke all on function public.saas_panel_json() from public, anon;
grant execute on function public.saas_panel_json() to authenticated;

/* El límite también se aplica fuera de la UI, incluso si se intenta llamar
   directamente a la RPC de alta de personal. */
create or replace function public.saas_basic_waiter_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_total integer;
begin
  if new.role <> 'garzon' then return new; end if;
  select lower(coalesce(plan, '')) into v_plan
    from public.saas_sucursales where id = new.sucursal_id;
  if v_plan in ('basico', 'basic') then
    select count(*) into v_total
      from public.staff s
     where s.sucursal_id = new.sucursal_id
       and s.role = 'garzon'
       and s.active is true;
    if v_total >= 2 then
      raise exception 'LIMITE_GARZONES_BASIC: solicita más garzones por soporte';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists staff_basic_waiter_limit on public.staff;
create trigger staff_basic_waiter_limit
before insert or update of role, sucursal_id, active on public.staff
for each row execute function public.saas_basic_waiter_limit();
revoke all on function public.saas_basic_waiter_limit() from public, anon, authenticated;

create or replace function public.saas_jefe_garzon_crear(
  p_sucursal uuid,
  p_nombre text,
  p_pin text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid;
  v_plan text;
begin
  if not public.pos_session_can_view_any(array['admin'])
     or not public.tenant_rls_can_access(p_sucursal) then
    raise exception 'SIN_PERMISO' using errcode = '42501';
  end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'El nombre no puede quedar vacío'; end if;
  if p_pin !~ '^[0-9]{6,8}$' then raise exception 'El PIN debe tener entre 6 y 8 dígitos'; end if;
  select lower(coalesce(plan, '')) into v_plan from public.saas_sucursales where id = p_sucursal;
  if v_plan in ('basico', 'basic') and
     (select count(*) from public.staff where sucursal_id = p_sucursal and role = 'garzon' and active) >= 2 then
    raise exception 'LIMITE_GARZONES_BASIC: solicita más garzones por soporte';
  end if;
  if exists (select 1 from public.staff s where s.sucursal_id = p_sucursal and s.pin_hash is not null and s.pin_hash = extensions.crypt(p_pin, s.pin_hash)) then
    raise exception 'Ese PIN ya está en uso en esta sucursal';
  end if;
  insert into public.staff (name, role, views, active, pin_hash, sucursal_id)
  values (trim(p_nombre), 'garzon', array['mesas','caja_propia','carta','propinas','premios'], true, extensions.crypt(p_pin, extensions.gen_salt('bf')), p_sucursal)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.saas_jefe_garzon_crear(uuid,text,text) from public, anon;
grant execute on function public.saas_jefe_garzon_crear(uuid,text,text) to authenticated;

create or replace function public.saas_jefe_garzon_crear_slug(
  p_slug text,
  p_nombre text,
  p_pin text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare v_sucursal uuid;
begin
  select id into v_sucursal
    from public.saas_sucursales
   where slug = trim(p_slug)
   limit 1;
  if v_sucursal is null then raise exception 'SUCURSAL_NO_ENCONTRADA'; end if;
  return public.saas_jefe_garzon_crear(v_sucursal, p_nombre, p_pin);
end;
$$;
revoke all on function public.saas_jefe_garzon_crear_slug(text,text,text) from public;
grant execute on function public.saas_jefe_garzon_crear_slug(text,text,text) to anon, authenticated;
