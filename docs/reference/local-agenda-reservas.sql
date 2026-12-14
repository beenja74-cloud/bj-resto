-- SQL aplicado; copia para referencia. Migración: supabase/migrations/20261213005152_local_agenda_reservas.sql
begin;
create table public.local_eventos (
  id uuid primary key default gen_random_uuid(),
  sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade,
  titulo text not null check(length(trim(titulo)) between 2 and 120),
  tipo text not null check(tipo in ('evento','promocion','dj','comida')),
  descripcion text not null default '' check(length(descripcion)<=1500),
  inicio timestamptz not null, fin timestamptz not null check(fin>inicio),
  flyer text not null default '' check(length(flyer)<=2048 and (flyer='' or flyer ~ '^https://[^/@[:space:]]+([/?#][^[:space:]]*)?$')),
  publicado boolean not null default false,
  updated_at timestamptz not null default now()
);
create index local_eventos_branch_date on public.local_eventos(sucursal_id,inicio);
revoke all on public.local_eventos from public,anon,authenticated;
grant all on public.local_eventos to service_role;
alter table public.local_eventos enable row level security;
create policy local_eventos_service on public.local_eventos for all to service_role using(true) with check(true);
create table public.local_reservas (
  id uuid primary key default gen_random_uuid(),
  sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade,
  request_id uuid not null, nombre text not null check(length(trim(nombre)) between 2 and 100),
  telefono text not null check(length(telefono)<=30 and telefono ~ '^\+?[0-9 ()-]{8,30}$' and length(regexp_replace(telefono,'[^0-9]','','g'))>=8),
  email text not null default '' check(length(email)<=255 and (email='' or email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  fecha timestamptz not null, personas integer not null check(personas between 1 and 50),
  notas text not null default '' check(length(notas)<=1000),
  consentimiento boolean not null check(consentimiento=true),
  estado text not null default 'pendiente' check(estado in ('pendiente','confirmada','rechazada')),
  created_at timestamptz not null default now(),
  unique(sucursal_id,request_id)
);
create index local_reservas_branch_date on public.local_reservas(sucursal_id,created_at desc);
revoke all on public.local_reservas from public,anon,authenticated;
grant all on public.local_reservas to service_role;
alter table public.local_reservas enable row level security;
create policy local_reservas_service on public.local_reservas for all to service_role using(true) with check(true);

-- Private helper: derive branch from slug, check current verified assignment.
create function public.local_agenda_admin_branch(p_slug text) returns uuid
language plpgsql security definer set search_path=public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'SIN_PERMISO' using errcode='42501'; end if;
  select id into v from public.saas_sucursales where slug=p_slug and not coalesce(archivada,false);
  if v is null or not public.pos_session_can_view_any(array['admin']) or not public.tenant_rls_can_access(v) then
    raise exception 'SIN_PERMISO' using errcode='42501';
  end if;
  return v;
end; $$;
revoke all on function public.local_agenda_admin_branch(text) from public,anon,authenticated;

create function public.local_agenda_publica(p_slug text) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare v uuid; result jsonb;
begin
  select id into v from public.saas_sucursales where slug=p_slug and activa and portada_visible and not coalesce(archivada,false);
  if v is null then raise exception 'LOCAL_NO_DISPONIBLE'; end if;
  select coalesce(jsonb_agg(to_jsonb(e)-'sucursal_id'-'updated_at' order by e.inicio),'[]'::jsonb) into result
  from (select * from public.local_eventos where sucursal_id=v and publicado and fin>=now() order by inicio limit 200) e;
  return jsonb_build_object('eventos',result);
end; $$;
revoke all on function public.local_agenda_publica(text) from public;
grant execute on function public.local_agenda_publica(text) to anon,authenticated,service_role;

create function public.local_agenda_admin(p_slug text) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare v uuid := public.local_agenda_admin_branch(p_slug); events jsonb; bookings jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(e)-'sucursal_id'-'updated_at' order by e.inicio),'[]'::jsonb) into events
  from (select * from public.local_eventos where sucursal_id=v order by inicio desc limit 200) e;
  select coalesce(jsonb_agg(to_jsonb(r)-'sucursal_id'-'request_id'-'consentimiento' order by r.created_at desc),'[]'::jsonb) into bookings
  from (select * from public.local_reservas where sucursal_id=v order by created_at desc limit 200) r;
  return jsonb_build_object('eventos',events,'reservas',bookings);
end; $$;
revoke all on function public.local_agenda_admin(text) from public,anon;
grant execute on function public.local_agenda_admin(text) to authenticated,service_role;

create function public.local_evento_guardar(p_slug text,p_evento jsonb) returns uuid
language plpgsql security definer set search_path=public as $$
declare v uuid := public.local_agenda_admin_branch(p_slug); eid uuid;
begin
  if p_evento is null or jsonb_typeof(p_evento)<>'object' or length(p_evento::text)>10000
    or not (p_evento ?& array['titulo','tipo','descripcion','inicio','fin','flyer','publicado'])
    or jsonb_typeof(p_evento->'publicado')<>'boolean' then raise exception 'EVENTO_INVALIDO'; end if;
  eid := nullif(p_evento->>'id','')::uuid;
  if eid is null then
    insert into public.local_eventos(sucursal_id,titulo,tipo,descripcion,inicio,fin,flyer,publicado)
    values(v,trim(p_evento->>'titulo'),p_evento->>'tipo',p_evento->>'descripcion',(p_evento->>'inicio')::timestamptz,(p_evento->>'fin')::timestamptz,p_evento->>'flyer',(p_evento->>'publicado')::boolean) returning id into eid;
  else
    update public.local_eventos set titulo=trim(p_evento->>'titulo'),tipo=p_evento->>'tipo',descripcion=p_evento->>'descripcion',inicio=(p_evento->>'inicio')::timestamptz,fin=(p_evento->>'fin')::timestamptz,flyer=p_evento->>'flyer',publicado=(p_evento->>'publicado')::boolean,updated_at=now() where id=eid and sucursal_id=v;
    if not found then raise exception 'SIN_PERMISO' using errcode='42501'; end if;
  end if;
  return eid;
end; $$;
revoke all on function public.local_evento_guardar(text,jsonb) from public,anon;
grant execute on function public.local_evento_guardar(text,jsonb) to authenticated,service_role;

create function public.local_reserva_solicitar(p_slug text,p_request_id uuid,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v uuid; rid uuid;
begin
  if p_request_id is null or p_datos is null or jsonb_typeof(p_datos)<>'object' or length(p_datos::text)>10000
    or not (p_datos ?& array['nombre','telefono','email','fecha','personas','notas','consentimiento'])
    or p_datos->'consentimiento' is distinct from 'true'::jsonb then raise exception 'RESERVA_INVALIDA'; end if;
  select id into v from public.saas_sucursales where slug=p_slug and activa and portada_visible and not coalesce(archivada,false);
  if v is null then raise exception 'LOCAL_NO_DISPONIBLE'; end if;
  -- Identical retry never inserts a second booking and never reveals personal data.
  select id into rid from public.local_reservas where sucursal_id=v and request_id=p_request_id;
  if rid is not null then return jsonb_build_object('id',rid,'estado','pendiente'); end if;
  if (p_datos->>'fecha')::timestamptz<=now() then raise exception 'FECHA_PASADA'; end if;
  insert into public.local_reservas(sucursal_id,request_id,nombre,telefono,email,fecha,personas,notas,consentimiento)
  values(v,p_request_id,trim(p_datos->>'nombre'),trim(p_datos->>'telefono'),trim(p_datos->>'email'),(p_datos->>'fecha')::timestamptz,(p_datos->>'personas')::integer,p_datos->>'notas',true)
  on conflict(sucursal_id,request_id) do nothing returning id into rid;
  if rid is null then select id into rid from public.local_reservas where sucursal_id=v and request_id=p_request_id; end if;
  return jsonb_build_object('id',rid,'estado','pendiente');
end; $$;
revoke all on function public.local_reserva_solicitar(text,uuid,jsonb) from public;
grant execute on function public.local_reserva_solicitar(text,uuid,jsonb) to anon,authenticated,service_role;

create function public.local_reserva_estado(p_slug text,p_id uuid,p_estado text) returns void
language plpgsql security definer set search_path=public as $$
declare v uuid := public.local_agenda_admin_branch(p_slug);
begin
  if p_estado not in ('confirmada','rechazada') or p_estado is null then raise exception 'ESTADO_INVALIDO'; end if;
  update public.local_reservas set estado=p_estado where id=p_id and sucursal_id=v and estado='pendiente';
  if not found then raise exception 'SOLICITUD_NO_DISPONIBLE'; end if;
end; $$;
revoke all on function public.local_reserva_estado(text,uuid,text) from public,anon;
grant execute on function public.local_reserva_estado(text,uuid,text) to authenticated,service_role;
commit;
