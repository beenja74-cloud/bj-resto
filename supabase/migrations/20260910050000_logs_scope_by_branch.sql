-- ============================================================================
-- 105 · Logs aislados por sucursal y panel maestro del equipo
--
-- La sucursal se deriva del token/sesión de personal en el servidor. Nunca se
-- acepta sucursal_id desde p_events ni desde el navegador.
--
-- Alcance:
--   superadmin del equipo: todos los locales, incluyendo filtro por sucursal;
--   equipo asignado: sólo las sucursales de saas_equipo_sucursales;
--   dueño/administrador de local: sólo la sucursal de su sesión POS;
--   demás usuarios: sin lectura de logs.
--
-- No elimina ni modifica eventos históricos; sólo rellena el tenant cuando se
-- puede determinar de forma inequívoca desde staff.sucursal_id.
-- ============================================================================

alter table public.app_logs
  add column if not exists sucursal_id uuid references public.saas_sucursales(id) on delete set null;
alter table public.app_log_sessions
  add column if not exists sucursal_id uuid references public.saas_sucursales(id) on delete set null;
alter table public.app_log_devices
  add column if not exists sucursal_id uuid references public.saas_sucursales(id) on delete set null;

create index if not exists app_logs_sucursal_created_idx
  on public.app_logs (sucursal_id, created_at desc);
create index if not exists app_log_sessions_sucursal_seen_idx
  on public.app_log_sessions (sucursal_id, last_seen_at desc);
create index if not exists app_log_devices_sucursal_seen_idx
  on public.app_log_devices (sucursal_id, last_seen_at desc);

-- Backfill seguro: sólo a partir del empleado que originó el evento/sesión.
update public.app_logs l
   set sucursal_id = s.sucursal_id
  from public.staff s
 where l.sucursal_id is null
   and l.staff_id = s.id
   and s.sucursal_id is not null;

update public.app_log_sessions l
   set sucursal_id = s.sucursal_id
  from public.staff s
 where l.sucursal_id is null
   and l.staff_id = s.id
   and s.sucursal_id is not null;

-- Un dispositivo puede usarse en más de un local. Para no dar una falsa
-- agregación global, se etiqueta con su última sesión conocida y las consultas
-- de locales sólo agregan sesiones pertenecientes al local solicitado.
update public.app_log_devices d
   set sucursal_id = x.sucursal_id
  from (
    select distinct on (client_id) client_id, sucursal_id
      from public.app_log_sessions
     where sucursal_id is not null
     order by client_id, last_seen_at desc
  ) x
 where d.sucursal_id is null
   and d.client_id = x.client_id;

-- Reemplaza la escritura para que todos los registros nuevos nazcan aislados.
create or replace function public.pos_log_batch(
  p_client_id text,
  p_session_id uuid,
  p_events jsonb default '[]'::jsonb,
  p_device jsonb default '{}'::jsonb,
  p_active_ms bigint default 0,
  p_token text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_staff_id uuid;
  v_staff_name text;
  v_role text;
  v_sucursal uuid;
  v_ip text := public.pos_request_ip();
  v_ua text := coalesce(nullif(p_device->>'user_agent', ''), public.pos_request_user_agent());
  v_active bigint := least(greatest(coalesce(p_active_ms, 0), 0), 86400000);
  v_new_session boolean := false;
  v_count int := 0;
  v_last_path text;
  v_level text;
  v_meta jsonb;
  e jsonb;
begin
  if p_client_id is null or p_session_id is null then return; end if;
  if p_events is not null and jsonb_typeof(p_events) <> 'array' then
    raise exception 'Los eventos deben venir en una lista';
  end if;
  if jsonb_array_length(coalesce(p_events, '[]'::jsonb)) > 200 then
    raise exception 'Demasiados eventos en un solo envío (máximo 200)';
  end if;

  begin
    select ps.staff_id, ps.name, ps.role::text, st.sucursal_id
      into v_staff_id, v_staff_name, v_role, v_sucursal
      from public.pos_try_session(coalesce(p_token, public.pos_request_token())) ps
      left join public.staff st on st.id = ps.staff_id;
  exception when others then
    v_staff_id := null; v_staff_name := null; v_role := null; v_sucursal := null;
  end;

  -- Auth del panel puede registrar telemetría, pero no se le inventa una
  -- sucursal: los eventos quedan globales sólo para el superadmin.
  if v_staff_id is null and auth.uid() is not null then
    v_staff_id := auth.uid();
    v_staff_name := coalesce((select u.email from auth.users u where u.id = auth.uid()), 'Administrador');
    v_role := 'admin';
  end if;

  insert into public.app_log_devices as d (
    client_id, sucursal_id, user_agent, platform, language, timezone, screen,
    device_kind, last_ip, last_staff_name, last_seen_at, total_active_ms, sessions_count)
  values (
    left(p_client_id, 120), v_sucursal, left(v_ua, 400), left(p_device->>'platform', 80),
    left(p_device->>'language', 40), left(p_device->>'timezone', 80), left(p_device->>'screen', 100),
    left(p_device->>'device_kind', 40), v_ip, v_staff_name, now(), v_active, 1)
  on conflict (client_id) do update set
    sucursal_id = coalesce(excluded.sucursal_id, d.sucursal_id),
    user_agent = coalesce(excluded.user_agent, d.user_agent),
    platform = coalesce(excluded.platform, d.platform),
    language = coalesce(excluded.language, d.language),
    timezone = coalesce(excluded.timezone, d.timezone),
    screen = coalesce(excluded.screen, d.screen),
    device_kind = coalesce(excluded.device_kind, d.device_kind),
    last_ip = coalesce(excluded.last_ip, d.last_ip),
    last_staff_name = coalesce(excluded.last_staff_name, d.last_staff_name),
    last_seen_at = now(), total_active_ms = d.total_active_ms + v_active;

  select count(*) = 0 into v_new_session
    from public.app_log_sessions where id = p_session_id;

  insert into public.app_log_sessions as s (
    id, client_id, sucursal_id, staff_id, staff_name, staff_role, ip, user_agent,
    active_ms, app_version)
  values (
    p_session_id, left(p_client_id, 120), v_sucursal, v_staff_id, v_staff_name,
    v_role, v_ip, v_ua, v_active, left(p_device->>'app_version', 40))
  on conflict (id) do update set
    sucursal_id = coalesce(excluded.sucursal_id, s.sucursal_id),
    staff_id = coalesce(excluded.staff_id, s.staff_id),
    staff_name = coalesce(excluded.staff_name, s.staff_name),
    staff_role = coalesce(excluded.staff_role, s.staff_role),
    ip = coalesce(excluded.ip, s.ip), user_agent = coalesce(excluded.user_agent, s.user_agent),
    last_seen_at = now(), active_ms = s.active_ms + v_active;

  if v_new_session then
    update public.app_log_devices set sessions_count = sessions_count + 1
     where client_id = p_client_id;
  end if;

  for e in select * from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) loop
    v_level := lower(coalesce(nullif(e->>'level', ''), 'info'));
    if v_level not in ('debug', 'info', 'warn', 'error', 'fatal') then v_level := 'info'; end if;
    v_meta := coalesce(e->'meta', '{}'::jsonb);
    if length(v_meta::text) > 20000 then v_meta := jsonb_build_object('recortado', true); end if;

    insert into public.app_logs (
      created_at, sucursal_id, client_id, session_id, staff_id, staff_name, staff_role,
      kind, action, level, path, message, duration_ms, ip, user_agent, meta)
    values (
      coalesce((e->>'at')::timestamptz, now()), v_sucursal, left(p_client_id, 120),
      p_session_id, v_staff_id, v_staff_name, v_role,
      left(coalesce(nullif(e->>'kind', ''), 'sistema'), 40),
      left(coalesce(nullif(e->>'action', ''), 'evento'), 80), v_level,
      left(nullif(e->>'path', ''), 300), left(coalesce(e->>'message', ''), 2000),
      nullif(e->>'duration_ms', '')::int, v_ip, v_ua, v_meta);
    v_count := v_count + 1;
    if nullif(e->>'path', '') is not null then v_last_path := left(e->>'path', 300); end if;
  end loop;

  update public.app_log_sessions
     set events_count = events_count + v_count,
         last_path = coalesce(v_last_path, last_path)
   where id = p_session_id;
end;
$$;

revoke all on function public.pos_log_batch(text, uuid, jsonb, jsonb, bigint, text) from public;
grant execute on function public.pos_log_batch(text, uuid, jsonb, jsonb, bigint, text) to anon, authenticated;

-- Scope for the POS owner/admin: derive it from the authenticated staff token.
create or replace function public.pos_log_scope_sucursal(p_token text default null)
returns uuid
language sql stable security definer set search_path = public, extensions
as $$
  select s.sucursal_id
    from public.pos_try_session(coalesce(p_token, public.pos_request_token())) ps
    join public.staff s on s.id = ps.staff_id
   limit 1
$$;
revoke all on function public.pos_log_scope_sucursal(text) from public;
grant execute on function public.pos_log_scope_sucursal(text) to anon, authenticated;

-- POS logs: owner/admin sees only its own branch; the developer superadmin may
-- use the SaaS master screen instead of this operational endpoint.
create or replace function public.admin_logs(
  p_from timestamptz default now() - interval '1 day', p_to timestamptz default now(),
  p_kind text default null, p_client_id text default null, p_staff_id uuid default null,
  p_search text default null, p_limit int default 300, p_token text default null
) returns setof public.app_logs
language plpgsql stable security definer set search_path = public, extensions
as $$
declare v_sucursal uuid;
begin
  if not public.pos_is_admin(p_token) then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  v_sucursal := public.pos_log_scope_sucursal(p_token);
  if v_sucursal is null and not coalesce(public.saas_alcance_total(), false) then
    raise exception 'PERMISO_DENEGADO: falta una sucursal propia' using errcode = '42501';
  end if;
  return query select l.* from public.app_logs l
   where l.created_at between p_from and p_to
     and (v_sucursal is null or l.sucursal_id = v_sucursal)
     and (p_kind is null or l.kind = p_kind)
     and (p_client_id is null or l.client_id = p_client_id)
     and (p_staff_id is null or l.staff_id = p_staff_id)
     and (p_search is null or p_search = '' or l.action ilike '%'||p_search||'%'
       or coalesce(l.message, '') ilike '%'||p_search||'%'
       or coalesce(l.path, '') ilike '%'||p_search||'%'
       or coalesce(l.staff_name, '') ilike '%'||p_search||'%'
       or coalesce(l.ip, '') ilike '%'||p_search||'%'
       or l.meta::text ilike '%'||p_search||'%')
   order by l.created_at desc limit greatest(least(coalesce(p_limit, 300), 2000), 1);
end;
$$;
revoke all on function public.admin_logs(timestamptz, timestamptz, text, text, uuid, text, int, text) from public;
grant execute on function public.admin_logs(timestamptz, timestamptz, text, text, uuid, text, int, text) to anon, authenticated;

-- Session/device endpoints use the same branch scope. Device metrics are
-- aggregated from scoped sessions, not from the global device accumulator.
create or replace function public.admin_log_sessions(
  p_from timestamptz default now() - interval '7 days', p_to timestamptz default now(),
  p_client_id text default null, p_limit int default 200, p_token text default null
) returns table (id uuid, client_id text, staff_id uuid, staff_name text, staff_role text, ip text, user_agent text, started_at timestamptz, last_seen_at timestamptz, active_ms bigint, events_count int, last_path text, device_kind text, platform text, screen text, timezone text)
language plpgsql stable security definer set search_path = public, extensions
as $$
declare v_sucursal uuid;
begin
  if not public.pos_is_admin(p_token) then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  v_sucursal := public.pos_log_scope_sucursal(p_token);
  if v_sucursal is null and not coalesce(public.saas_alcance_total(), false) then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  return query select s.id, s.client_id, s.staff_id, s.staff_name, s.staff_role, s.ip, s.user_agent,
    s.started_at, s.last_seen_at, s.active_ms, s.events_count, s.last_path,
    d.device_kind, d.platform, d.screen, d.timezone
   from public.app_log_sessions s left join public.app_log_devices d on d.client_id = s.client_id
  where s.started_at between p_from and p_to and (p_client_id is null or s.client_id = p_client_id)
    and (v_sucursal is null or s.sucursal_id = v_sucursal)
  order by s.last_seen_at desc limit greatest(least(coalesce(p_limit, 200), 1000), 1);
end;
$$;
revoke all on function public.admin_log_sessions(timestamptz, timestamptz, text, int, text) from public;
grant execute on function public.admin_log_sessions(timestamptz, timestamptz, text, int, text) to anon, authenticated;

create or replace function public.admin_log_devices(p_limit int default 200, p_token text default null)
returns setof public.app_log_devices
language plpgsql stable security definer set search_path = public, extensions
as $$
declare v_sucursal uuid;
begin
  if not public.pos_is_admin(p_token) then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  v_sucursal := public.pos_log_scope_sucursal(p_token);
  if v_sucursal is null and not coalesce(public.saas_alcance_total(), false) then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  return query select d.* from public.app_log_devices d
   where v_sucursal is null or d.sucursal_id = v_sucursal
   order by d.last_seen_at desc limit greatest(least(coalesce(p_limit, 200), 1000), 1);
end;
$$;
revoke all on function public.admin_log_devices(int, text) from public;
grant execute on function public.admin_log_devices(int, text) to anon, authenticated;

-- SaaS master/assigned panel endpoint. The existing scope helpers enforce:
-- superadmin = all, assigned team account = assigned branches only.
create or replace function public.saas_logs(
  p_sucursal uuid default null, p_from timestamptz default now() - interval '1 day',
  p_to timestamptz default now(), p_kind text default null, p_level text default null,
  p_search text default null, p_limit int default 300
) returns table (id bigint, created_at timestamptz, sucursal_id uuid, sucursal text,
  restaurante text, client_id text, session_id uuid, staff_name text, staff_role text,
  kind text, action text, level text, path text, message text, duration_ms int, ip text, meta jsonb)
language plpgsql stable security definer set search_path = public, extensions
as $$
begin
  if not public.saas_es_admin() then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  if p_sucursal is not null then perform public.saas_exige_sucursal(p_sucursal); end if;
  return query select l.id, l.created_at, l.sucursal_id, su.nombre, r.nombre, l.client_id,
    l.session_id, l.staff_name, l.staff_role, l.kind, l.action, l.level, l.path,
    l.message, l.duration_ms, l.ip, l.meta
   from public.app_logs l
   left join public.saas_sucursales su on su.id = l.sucursal_id
   left join public.saas_restaurantes r on r.id = su.restaurante_id
  where l.created_at between p_from and p_to
    and (p_sucursal is null or l.sucursal_id = p_sucursal)
    and (public.saas_alcance_total() or public.saas_ve_sucursal(l.sucursal_id))
    and (p_kind is null or p_kind = '' or l.kind = p_kind)
    and (p_level is null or p_level = '' or l.level = p_level)
    and (p_search is null or p_search = '' or l.action ilike '%'||p_search||'%'
      or coalesce(l.message, '') ilike '%'||p_search||'%'
      or coalesce(l.path, '') ilike '%'||p_search||'%'
      or coalesce(l.staff_name, '') ilike '%'||p_search||'%'
      or coalesce(l.ip, '') ilike '%'||p_search||'%'
      or l.meta::text ilike '%'||p_search||'%')
  order by l.created_at desc limit greatest(least(coalesce(p_limit, 300), 2000), 1);
end;
$$;
revoke all on function public.saas_logs(uuid, timestamptz, timestamptz, text, text, text, int) from public;
grant execute on function public.saas_logs(uuid, timestamptz, timestamptz, text, text, text, int) to authenticated;

-- Los endpoints de resumen/sesiones/equipos del panel siguen usando las
-- mismas funciones históricas, que ya llaman saas_exige_sucursal y
-- saas_ve_sucursal; su lectura queda acotada por el mismo alcance.
-- ============================================================================
