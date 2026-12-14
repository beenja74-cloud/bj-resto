-- ===== 17_pos-offline.sql =====
alter table public.kitchen_tickets add column if not exists batch_id uuid;
create unique index if not exists kitchen_tickets_batch_id_key
  on public.kitchen_tickets (batch_id) where batch_id is not null;

alter table public.cash_sessions  add column if not exists client_key text;
alter table public.cash_sessions  add column if not exists close_key  text;
alter table public.cash_movements add column if not exists client_key text;

create unique index if not exists cash_sessions_client_key_idx
  on public.cash_sessions (client_key) where client_key is not null;
create unique index if not exists cash_sessions_close_key_idx
  on public.cash_sessions (close_key) where close_key is not null;
create unique index if not exists cash_movements_client_key_idx
  on public.cash_movements (client_key) where client_key is not null;

drop function if exists public.pos_open_cash_session(text, int);
create or replace function public.pos_open_cash_session(
  p_token text, p_opening_amount int, p_client_key text default null
) returns public.cash_sessions language plpgsql security definer set search_path = public, extensions
as $$ declare v_actor record; v_session public.cash_sessions; begin
  select * into v_actor from public.pos_authorize(p_token, 'caja_abrir');
  if p_client_key is not null then
    select * into v_session from public.cash_sessions where client_key = p_client_key;
    if found then return v_session; end if;
  end if;
  if exists (select 1 from public.cash_sessions where status = 'abierta') then
    raise exception 'Ya existe una caja abierta. Ciérrala antes de abrir otra.';
  end if;
  insert into public.cash_sessions (opening_amount, opened_by, opened_by_name, client_key)
  values (greatest(0, coalesce(p_opening_amount, 0)), v_actor.staff_id, v_actor.name, p_client_key)
  returning * into v_session;
  return v_session;
end; $$;
revoke all on function public.pos_open_cash_session(text, int, text) from public;
grant execute on function public.pos_open_cash_session(text, int, text) to anon, authenticated;

drop function if exists public.pos_cash_movement(text, uuid, text, int, text, text, text, text);
create or replace function public.pos_cash_movement(
  p_token text, p_session_id uuid, p_kind text, p_amount int, p_reason text,
  p_category text default null, p_supplier text default null, p_document text default null,
  p_client_key text default null
) returns public.cash_movements language plpgsql security definer set search_path = public, extensions
as $$ declare v_actor record; v_session public.cash_sessions; v_movement public.cash_movements; begin
  select * into v_actor from public.pos_authorize(p_token, 'caja_ajuste');
  if p_client_key is not null then
    select * into v_movement from public.cash_movements where client_key = p_client_key;
    if found then return v_movement; end if;
  end if;
  if p_amount <= 0 then raise exception 'El monto del movimiento debe ser mayor a 0'; end if;
  select * into v_session from public.cash_sessions where id = p_session_id;
  if not found or v_session.status <> 'abierta' then raise exception 'La caja indicada no está abierta'; end if;
  insert into public.cash_movements (session_id, kind, amount, reason, staff_id, staff_name, client_key)
  values (p_session_id, p_kind, p_amount, p_reason, v_actor.staff_id, v_actor.name, p_client_key)
  returning * into v_movement;
  begin
    update public.cash_movements set category = p_category, supplier = p_supplier, document = p_document
    where id = v_movement.id returning * into v_movement;
  exception when undefined_column then null;
  end;
  return v_movement;
end; $$;
revoke all on function public.pos_cash_movement(text, uuid, text, int, text, text, text, text, text) from public;
grant execute on function public.pos_cash_movement(text, uuid, text, int, text, text, text, text, text) to anon, authenticated;

drop function if exists public.pos_close_cash_session(text, uuid, int, int, int, text, int);
create or replace function public.pos_close_cash_session(
  p_token text, p_session_id uuid, p_counted_cash int, p_counted_card int,
  p_counted_transfer int, p_notes text, p_expected_cash int, p_client_key text default null
) returns public.cash_sessions language plpgsql security definer set search_path = public, extensions
as $$ declare v_actor record; v_session public.cash_sessions; v_diff int; begin
  select * into v_actor from public.pos_authorize(p_token, 'caja_abrir');
  if p_client_key is not null then
    select * into v_session from public.cash_sessions where close_key = p_client_key;
    if found then return v_session; end if;
  end if;
  select * into v_session from public.cash_sessions where id = p_session_id for update;
  if not found or v_session.status <> 'abierta' then raise exception 'No hay una caja abierta para cerrar'; end if;
  v_diff := coalesce(p_counted_cash, 0) - coalesce(p_expected_cash, 0);
  if v_diff <> 0 and (p_notes is null or length(trim(p_notes)) = 0) then
    raise exception 'Hay una diferencia de %; deja una nota explicando el motivo antes de cerrar', v_diff;
  end if;
  update public.cash_sessions set status = 'cerrada', closed_at = now(), closed_by = v_actor.staff_id,
    closed_by_name = v_actor.name, counted_cash = p_counted_cash, counted_card = p_counted_card,
    counted_transfer = p_counted_transfer, notes = p_notes, close_key = p_client_key
  where id = p_session_id returning * into v_session;
  return v_session;
end; $$;
revoke all on function public.pos_close_cash_session(text, uuid, int, int, int, text, int, text) from public;
grant execute on function public.pos_close_cash_session(text, uuid, int, int, int, text, int, text) to anon, authenticated;

alter table public.menu_items add column if not exists details text;
alter table public.menu_items add column if not exists variants jsonb not null default '[]'::jsonb;

create or replace function public.pos_renew_session(p_token text) returns timestamptz
language plpgsql volatile security definer set search_path = public, extensions
as $$ declare v_hash text := public.pos_hash_token(p_token); v_expires timestamptz := now() + interval '16 hours'; begin
  update public.staff_sessions set expires_at = v_expires, last_seen_at = now()
  where token_hash = v_hash and revoked_at is null and expires_at > now()
  returning expires_at into v_expires;
  if not found then raise exception 'SESION_INVALIDA' using errcode = '28000'; end if;
  return v_expires;
end; $$;
revoke all on function public.pos_renew_session(text) from public;
grant execute on function public.pos_renew_session(text) to anon, authenticated;

create table if not exists public.table_locks (
  table_id uuid not null, device_id text not null, device_name text, staff_name text,
  updated_at timestamptz not null default now(), primary key (table_id, device_id)
);
create index if not exists table_locks_updated_at_idx on public.table_locks (updated_at desc);
grant select, insert, update, delete on public.table_locks to anon, authenticated;
grant all on public.table_locks to service_role;
alter table public.table_locks enable row level security;
drop policy if exists "avisos de mesa en edicion" on public.table_locks;
create policy "avisos de mesa en edicion" on public.table_locks
  for all to anon, authenticated using (true) with check (true);

-- ===== 18_pos-logs.sql =====
create table if not exists public.app_log_devices (
  client_id text primary key, label text, user_agent text, platform text,
  language text, timezone text, screen text, device_kind text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_ip text, last_staff_name text,
  total_active_ms bigint not null default 0, sessions_count int not null default 0
);
create table if not exists public.app_log_sessions (
  id uuid primary key, client_id text not null, staff_id uuid, staff_name text,
  staff_role text, ip text, user_agent text,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  active_ms bigint not null default 0, events_count int not null default 0,
  last_path text, app_version text
);
create table if not exists public.app_logs (
  id bigint generated by default as identity primary key,
  created_at timestamptz not null default now(),
  client_id text, session_id uuid, staff_id uuid, staff_name text, staff_role text,
  kind text not null, action text not null, level text not null default 'info',
  path text, message text, duration_ms int, ip text, user_agent text,
  meta jsonb not null default '{}'::jsonb
);

create index if not exists app_logs_created_idx on public.app_logs (created_at desc);
create index if not exists app_logs_kind_idx on public.app_logs (kind, created_at desc);
create index if not exists app_logs_client_idx on public.app_logs (client_id, created_at desc);
create index if not exists app_logs_staff_idx on public.app_logs (staff_id, created_at desc);
create index if not exists app_log_sessions_client_idx on public.app_log_sessions (client_id, started_at desc);
create index if not exists app_log_sessions_started_idx on public.app_log_sessions (started_at desc);

revoke all on public.app_logs from anon, authenticated;
revoke all on public.app_log_sessions from anon, authenticated;
revoke all on public.app_log_devices from anon, authenticated;
grant all on public.app_logs to service_role;
grant all on public.app_log_sessions to service_role;
grant all on public.app_log_devices to service_role;
alter table public.app_logs enable row level security;
alter table public.app_log_sessions enable row level security;
alter table public.app_log_devices enable row level security;

create or replace function public.pos_request_user_agent() returns text language sql stable
as $$ select nullif(coalesce(current_setting('request.headers', true)::json->>'user-agent', ''), '') $$;

create or replace function public.pos_is_admin(p_token text default null) returns boolean
language plpgsql stable security definer set search_path = public, extensions
as $$ declare v record; begin
  select * into v from public.pos_try_session(coalesce(p_token, public.pos_request_token()));
  if found and v.role = 'admin' then return true; end if;
  if auth.uid() is not null and public.has_role(auth.uid(), 'admin') then return true; end if;
  return false;
end; $$;
revoke all on function public.pos_is_admin(text) from public;
grant execute on function public.pos_is_admin(text) to anon, authenticated;

create or replace function public.pos_log_batch(
  p_client_id text, p_session_id uuid, p_events jsonb default '[]'::jsonb,
  p_device jsonb default '{}'::jsonb, p_active_ms bigint default 0, p_token text default null
) returns void language plpgsql volatile security definer set search_path = public, extensions
as $$ declare
  v_staff_id uuid; v_staff_name text; v_role text;
  v_ip text := public.pos_request_ip();
  v_ua text := coalesce(nullif(p_device->>'user_agent', ''), public.pos_request_user_agent());
  v_active bigint := greatest(coalesce(p_active_ms, 0), 0);
  v_new_session boolean := false; v_count int := 0; v_last_path text; e jsonb;
begin
  if p_client_id is null or p_session_id is null then return; end if;
  begin
    select s.staff_id, s.name, s.role::text into v_staff_id, v_staff_name, v_role
    from public.pos_try_session(coalesce(p_token, public.pos_request_token())) s;
  exception when others then v_staff_id := null; end;
  if v_staff_id is null and auth.uid() is not null then
    v_staff_id := auth.uid();
    v_staff_name := coalesce((select u.email from auth.users u where u.id = auth.uid()), 'Administrador');
    v_role := 'admin';
  end if;
  insert into public.app_log_devices as d (client_id, user_agent, platform, language, timezone, screen, device_kind, last_ip, last_staff_name, last_seen_at, total_active_ms, sessions_count)
  values (p_client_id, v_ua, p_device->>'platform', p_device->>'language', p_device->>'timezone', p_device->>'screen', p_device->>'device_kind', v_ip, v_staff_name, now(), v_active, 1)
  on conflict (client_id) do update set
    user_agent = coalesce(excluded.user_agent, d.user_agent), platform = coalesce(excluded.platform, d.platform),
    language = coalesce(excluded.language, d.language), timezone = coalesce(excluded.timezone, d.timezone),
    screen = coalesce(excluded.screen, d.screen), device_kind = coalesce(excluded.device_kind, d.device_kind),
    last_ip = coalesce(excluded.last_ip, d.last_ip), last_staff_name = coalesce(excluded.last_staff_name, d.last_staff_name),
    last_seen_at = now(), total_active_ms = d.total_active_ms + v_active;
  select count(*) = 0 into v_new_session from public.app_log_sessions where id = p_session_id;
  insert into public.app_log_sessions as s (id, client_id, staff_id, staff_name, staff_role, ip, user_agent, active_ms, app_version)
  values (p_session_id, p_client_id, v_staff_id, v_staff_name, v_role, v_ip, v_ua, v_active, p_device->>'app_version')
  on conflict (id) do update set
    staff_id = coalesce(excluded.staff_id, s.staff_id), staff_name = coalesce(excluded.staff_name, s.staff_name),
    staff_role = coalesce(excluded.staff_role, s.staff_role), ip = coalesce(excluded.ip, s.ip),
    user_agent = coalesce(excluded.user_agent, s.user_agent), last_seen_at = now(), active_ms = s.active_ms + v_active;
  if v_new_session then
    update public.app_log_devices set sessions_count = sessions_count + 1 where client_id = p_client_id;
  end if;
  for e in select * from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) loop
    insert into public.app_logs (created_at, client_id, session_id, staff_id, staff_name, staff_role, kind, action, level, path, message, duration_ms, ip, user_agent, meta)
    values (coalesce((e->>'at')::timestamptz, now()), p_client_id, p_session_id, v_staff_id, v_staff_name, v_role,
      coalesce(nullif(e->>'kind', ''), 'sistema'), coalesce(nullif(e->>'action', ''), 'evento'),
      coalesce(nullif(e->>'level', ''), 'info'), nullif(e->>'path', ''), left(coalesce(e->>'message', ''), 2000),
      nullif(e->>'duration_ms', '')::int, v_ip, v_ua, coalesce(e->'meta', '{}'::jsonb));
    v_count := v_count + 1;
    if coalesce(nullif(e->>'path', ''), null) is not null then v_last_path := e->>'path'; end if;
  end loop;
  update public.app_log_sessions set events_count = events_count + v_count, last_path = coalesce(v_last_path, last_path) where id = p_session_id;
end; $$;
revoke all on function public.pos_log_batch(text, uuid, jsonb, jsonb, bigint, text) from public;
grant execute on function public.pos_log_batch(text, uuid, jsonb, jsonb, bigint, text) to anon, authenticated;

create or replace function public.admin_logs(
  p_from timestamptz default now() - interval '1 day', p_to timestamptz default now(),
  p_kind text default null, p_client_id text default null, p_staff_id uuid default null,
  p_search text default null, p_limit int default 300, p_token text default null
) returns setof public.app_logs language plpgsql stable security definer set search_path = public, extensions
as $$ begin
  if not public.pos_is_admin(p_token) then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  return query select * from public.app_logs l
  where l.created_at >= p_from and l.created_at <= p_to
    and (p_kind is null or l.kind = p_kind)
    and (p_client_id is null or l.client_id = p_client_id)
    and (p_staff_id is null or l.staff_id = p_staff_id)
    and (p_search is null or p_search = '' or l.action ilike '%' || p_search || '%' or coalesce(l.message, '') ilike '%' || p_search || '%' or coalesce(l.path, '') ilike '%' || p_search || '%' or coalesce(l.staff_name, '') ilike '%' || p_search || '%' or coalesce(l.ip, '') ilike '%' || p_search || '%')
  order by l.created_at desc limit greatest(least(coalesce(p_limit, 300), 2000), 1);
end; $$;
revoke all on function public.admin_logs(timestamptz, timestamptz, text, text, uuid, text, int, text) from public;
grant execute on function public.admin_logs(timestamptz, timestamptz, text, text, uuid, text, int, text) to anon, authenticated;

create or replace function public.admin_log_sessions(
  p_from timestamptz default now() - interval '7 days', p_to timestamptz default now(),
  p_client_id text default null, p_limit int default 200, p_token text default null
) returns table (id uuid, client_id text, staff_id uuid, staff_name text, staff_role text, ip text, user_agent text, started_at timestamptz, last_seen_at timestamptz, active_ms bigint, events_count int, last_path text, device_kind text, platform text, screen text, timezone text)
language plpgsql stable security definer set search_path = public, extensions
as $$ begin
  if not public.pos_is_admin(p_token) then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  return query select s.id, s.client_id, s.staff_id, s.staff_name, s.staff_role, s.ip, s.user_agent, s.started_at, s.last_seen_at, s.active_ms, s.events_count, s.last_path, d.device_kind, d.platform, d.screen, d.timezone
  from public.app_log_sessions s left join public.app_log_devices d on d.client_id = s.client_id
  where s.started_at >= p_from and s.started_at <= p_to and (p_client_id is null or s.client_id = p_client_id)
  order by s.last_seen_at desc limit greatest(least(coalesce(p_limit, 200), 1000), 1);
end; $$;
revoke all on function public.admin_log_sessions(timestamptz, timestamptz, text, int, text) from public;
grant execute on function public.admin_log_sessions(timestamptz, timestamptz, text, int, text) to anon, authenticated;

create or replace function public.admin_log_devices(p_limit int default 200, p_token text default null)
returns setof public.app_log_devices language plpgsql stable security definer set search_path = public, extensions
as $$ begin
  if not public.pos_is_admin(p_token) then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  return query select * from public.app_log_devices order by last_seen_at desc limit greatest(least(coalesce(p_limit, 200), 1000), 1);
end; $$;
revoke all on function public.admin_log_devices(int, text) from public;
grant execute on function public.admin_log_devices(int, text) to anon, authenticated;

create or replace function public.admin_log_purge(p_days int default 90, p_token text default null) returns int
language plpgsql volatile security definer set search_path = public, extensions
as $$ declare v_cut timestamptz := now() - make_interval(days => greatest(coalesce(p_days, 90), 1)); v_deleted int; begin
  if not public.pos_is_admin(p_token) then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  delete from public.app_logs where created_at < v_cut; get diagnostics v_deleted = row_count;
  delete from public.app_log_sessions where last_seen_at < v_cut;
  return v_deleted;
end; $$;
revoke all on function public.admin_log_purge(int, text) from public;
grant execute on function public.admin_log_purge(int, text) to anon, authenticated;

-- ===== 19_pos-hotfix-vuelto-y-login.sql =====
alter table public.staff_login_attempts add column if not exists device_id text;
alter table public.staff_login_attempts add column if not exists pin_fingerprint text;

drop function if exists public.staff_login(text);
create or replace function public.staff_login(p_pin text)
returns table (token text, expires_at timestamptz, id uuid, name text, role public.app_role, views text[])
language plpgsql volatile security definer set search_path = public, extensions
as $$ declare
  v_ip text := public.pos_request_ip(); v_device text := public.pos_request_device();
  v_fingerprint text := public.pos_hash_token(coalesce(p_pin, ''));
  v_fails int; v_ip_fails int; v_staff public.staff; v_token text;
  v_expires timestamptz := now() + interval '12 hours';
begin
  select count(*) into v_fails from public.staff_login_attempts a
  where not a.success and a.created_at > now() - interval '15 minutes'
    and (case when v_device is not null then a.device_id = v_device
         else coalesce(a.ip,'') = coalesce(v_ip,'') and a.pin_fingerprint = v_fingerprint end);
  if v_fails >= 5 then raise exception 'BLOQUEADO' using errcode = '28000'; end if;
  select count(*) into v_ip_fails from public.staff_login_attempts a
  where not a.success and a.created_at > now() - interval '15 minutes' and coalesce(a.ip,'') = coalesce(v_ip,'');
  if v_ip_fails >= 50 then raise exception 'BLOQUEADO' using errcode = '28000'; end if;
  if p_pin !~ '^[0-9]{6,8}$' then
    insert into public.staff_login_attempts (staff_id, success, ip, device_id, pin_fingerprint) values (null, false, v_ip, v_device, v_fingerprint);
    raise exception 'PIN_INVALIDO' using errcode = '28000';
  end if;
  select s.* into v_staff from public.staff s where s.active and s.pin_hash is not null and s.pin_hash = extensions.crypt(p_pin, s.pin_hash) limit 1;
  if not found then
    insert into public.staff_login_attempts (staff_id, success, ip, device_id, pin_fingerprint) values (null, false, v_ip, v_device, v_fingerprint);
    raise exception 'PIN_INVALIDO' using errcode = '28000';
  end if;
  delete from public.staff_sessions where expires_at < now() - interval '7 days';
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.staff_sessions (staff_id, token_hash, expires_at, created_ip) values (v_staff.id, public.pos_hash_token(v_token), v_expires, v_ip);
  insert into public.staff_login_attempts (staff_id, success, ip, device_id, pin_fingerprint) values (v_staff.id, true, v_ip, v_device, v_fingerprint);
  delete from public.staff_login_attempts a where not a.success and a.created_at > now() - interval '15 minutes' and v_device is not null and a.device_id = v_device;
  token := v_token; expires_at := v_expires; id := v_staff.id; name := v_staff.name; role := v_staff.role; views := v_staff.views; return next;
end; $$;
revoke all on function public.staff_login(text) from public;
grant execute on function public.staff_login(text) to anon, authenticated;

-- Checkout with fixed change_given
drop function if exists public.pos_checkout(uuid, text, int, int, int, jsonb, int, text, uuid, text, text);
create or replace function public.pos_checkout(
  p_token text, p_table_id uuid, p_method text, p_discount int, p_tip int,
  p_splits int, p_charges jsonb, p_received int, p_note text, p_idempotency_key text
) returns public.payments language plpgsql security definer set search_path = public, extensions
as $$ declare
  v_actor record; v_order public.orders; v_table public.restaurant_tables;
  v_subtotal int; v_discount int; v_neto int; v_tip int; v_total int;
  v_charges_total int; v_cash_total int; v_session_id uuid;
  v_waiter_id uuid; v_waiter_name text; v_payment public.payments; v_existing public.payments;
begin
  select * into v_actor from public.pos_authorize(p_token, 'cobrar');
  if p_idempotency_key is not null then
    select * into v_existing from public.payments where idempotency_key = p_idempotency_key;
    if found then return v_existing; end if;
  end if;
  select * into v_table from public.restaurant_tables where id = p_table_id for update;
  if not found then raise exception 'Mesa no encontrada'; end if;
  if v_actor.role <> 'admin' and not ('caja' = any(coalesce(v_actor.views, '{}'))) and v_table.waiter_id is not null and v_table.waiter_id <> v_actor.staff_id then
    raise exception 'PERMISO_DENEGADO' using errcode = '42501';
  end if;
  select * into v_order from public.orders where table_id = p_table_id and status = 'abierta' order by created_at desc limit 1 for update;
  if not found then raise exception 'No hay un pedido abierto para esta mesa'; end if;
  select coalesce(sum((ol.unit_price + coalesce((select sum((m->>'price')::int) from jsonb_array_elements(ol.modifiers) m), 0)) * ol.qty), 0) into v_subtotal from public.order_lines ol where ol.order_id = v_order.id;
  v_discount := greatest(0, least(coalesce(p_discount, 0), v_subtotal)); v_neto := v_subtotal - v_discount;
  v_tip := greatest(0, coalesce(p_tip, 0)); v_total := v_neto + v_tip;
  select coalesce(sum((c->>'amount')::int), 0) into v_charges_total from jsonb_array_elements(p_charges) c;
  select coalesce(sum((c->>'amount')::int), 0) into v_cash_total from jsonb_array_elements(p_charges) c where c->>'method' = 'efectivo';
  if abs(v_charges_total - v_total) > 1 then raise exception 'Los medios de pago (%) no cuadran con el total (%)', v_charges_total, v_total; end if;
  select id into v_session_id from public.cash_sessions where status = 'abierta' order by opened_at desc limit 1;
  v_waiter_id := v_table.waiter_id; select name into v_waiter_name from public.staff where id = v_waiter_id;
  begin
    insert into public.payments (order_id, ticket, table_code, method, amount, tip, splits, cash_session_id, discount, tip_percent, received, change_given, note, breakdown, cashier_id, cashier_name, waiter_id, waiter_name, guests, idempotency_key)
    values (v_order.id, v_order.ticket, v_table.code, p_method, v_total, v_tip, greatest(1, coalesce(p_splits, 1)), v_session_id, v_discount, null, p_received,
      case when p_received is not null then greatest(0, p_received - v_cash_total) else null end,
      p_note, p_charges, v_actor.staff_id, v_actor.name, v_waiter_id, v_waiter_name, v_table.guests, p_idempotency_key)
    returning * into v_payment;
  exception when unique_violation then
    if p_idempotency_key is null then raise; end if;
    select * into v_existing from public.payments where idempotency_key = p_idempotency_key;
    if not found then raise; end if;
    return v_existing;
  end;
  update public.orders set status = 'pagada' where id = v_order.id;
  update public.kitchen_tickets set status = 'entregado' where order_id = v_order.id;
  update public.restaurant_tables set status = 'libre', guests = 0, opened_at = null where id = p_table_id;
  return v_payment;
end; $$;
revoke all on function public.pos_checkout(text, uuid, text, int, int, int, jsonb, int, text, text) from public;
grant execute on function public.pos_checkout(text, uuid, text, int, int, int, jsonb, int, text, text) to anon, authenticated;

do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'pos_checkout'
      and pg_get_function_identity_arguments(p.oid) <> 'text, uuid, text, integer, integer, integer, jsonb, integer, text, text'
  loop execute format('drop function %s', r.sig); end loop;
end $$;