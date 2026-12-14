-- 20260912070000 · Colaboraciones públicas y auditoría web del equipo
-- Las solicitudes públicas sólo crean una fila pendiente. La lectura y los cambios
-- quedan restringidos a saas_es_admin(), que incluye el equipo desarrollador.

create table if not exists public.saas_colaboraciones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  email text not null,
  mensaje text not null,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'contactado', 'en_proceso', 'cerrado', 'descartado')),
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

create index if not exists saas_colaboraciones_estado_idx
  on public.saas_colaboraciones (estado, creado desc);

create table if not exists public.saas_auditorias_web (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  estado text not null default 'completada'
    check (estado in ('completada', 'con_alertas', 'fallida')),
  puntuacion integer not null default 0 check (puntuacion between 0 and 100),
  hallazgos jsonb not null default '[]'::jsonb,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

create index if not exists saas_auditorias_web_creado_idx
  on public.saas_auditorias_web (creado desc);

alter table public.saas_colaboraciones enable row level security;
alter table public.saas_auditorias_web enable row level security;
revoke all on public.saas_colaboraciones, public.saas_auditorias_web from public, anon, authenticated;
grant all on public.saas_colaboraciones, public.saas_auditorias_web to service_role;

drop function if exists public.saas_colaboracion_solicitar(text, text, text);
create or replace function public.saas_colaboracion_solicitar(
  p_nombre text,
  p_email text,
  p_mensaje text
)
returns table (id uuid, nombre text, email text, estado text)
language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  if length(trim(coalesce(p_nombre, ''))) < 2
    or length(trim(coalesce(p_email, ''))) < 5
    or position('@' in p_email) = 0
    or length(trim(coalesce(p_mensaje, ''))) < 10 then
    raise exception 'DATOS_INVALIDOS: completa nombre, correo y mensaje';
  end if;
  insert into public.saas_colaboraciones(nombre, email, mensaje)
  values (left(trim(p_nombre), 160), left(trim(p_email), 240), left(trim(p_mensaje), 4000))
  returning saas_colaboraciones.id into v_id;
  return query
    select c.id, c.nombre, c.email, c.estado
    from public.saas_colaboraciones c where c.id = v_id;
end;
$$;
revoke all on function public.saas_colaboracion_solicitar(text, text, text) from public, authenticated;
grant execute on function public.saas_colaboracion_solicitar(text, text, text) to anon;

drop function if exists public.saas_colaboraciones_listar();
create or replace function public.saas_colaboraciones_listar()
returns table (id uuid, nombre text, email text, mensaje text, estado text, creado timestamptz, actualizado timestamptz)
language sql security definer set search_path = public
as $$
  select c.id, c.nombre, c.email, c.mensaje, c.estado, c.creado, c.actualizado
  from public.saas_colaboraciones c
  where public.saas_es_admin()
  order by c.creado desc;
$$;
revoke all on function public.saas_colaboraciones_listar() from public, anon;
grant execute on function public.saas_colaboraciones_listar() to authenticated;

drop function if exists public.saas_colaboracion_estado(uuid, text);
create or replace function public.saas_colaboracion_estado(p_id uuid, p_estado text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.saas_es_admin() then raise exception 'PERMISO_DENEGADO'; end if;
  if p_estado not in ('pendiente', 'contactado', 'en_proceso', 'cerrado', 'descartado') then
    raise exception 'ESTADO_INVALIDO';
  end if;
  update public.saas_colaboraciones
  set estado = p_estado, actualizado = now()
  where id = p_id;
end;
$$;
revoke all on function public.saas_colaboracion_estado(uuid, text) from public, anon;
grant execute on function public.saas_colaboracion_estado(uuid, text) to authenticated;

drop function if exists public.saas_auditorias_web_listar();
create or replace function public.saas_auditorias_web_listar()
returns table (id uuid, url text, estado text, puntuacion integer, hallazgos jsonb, creado timestamptz, actualizado timestamptz)
language sql security definer set search_path = public
as $$
  select a.id, a.url, a.estado, a.puntuacion, a.hallazgos, a.creado, a.actualizado
  from public.saas_auditorias_web a
  where public.saas_es_admin()
  order by a.creado desc;
$$;
revoke all on function public.saas_auditorias_web_listar() from public, anon;
grant execute on function public.saas_auditorias_web_listar() to authenticated;

drop function if exists public.saas_auditoria_web_guardar(text, text, integer, jsonb);
create or replace function public.saas_auditoria_web_guardar(
  p_url text,
  p_estado text,
  p_puntuacion integer,
  p_hallazgos jsonb
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  if not public.saas_es_admin() then raise exception 'PERMISO_DENEGADO'; end if;
  if p_url !~ '^https?://' then raise exception 'URL_INVALIDA'; end if;
  insert into public.saas_auditorias_web(url, estado, puntuacion, hallazgos)
  values (left(trim(p_url), 500), p_estado, greatest(0, least(100, p_puntuacion)), coalesce(p_hallazgos, '[]'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.saas_auditoria_web_guardar(text, text, integer, jsonb) from public, anon;
grant execute on function public.saas_auditoria_web_guardar(text, text, integer, jsonb) to authenticated;
