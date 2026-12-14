-- ===== 12_pos-identidad.sql =====
create extension if not exists pgcrypto with schema extensions;

alter table public.orders add column if not exists created_at timestamptz not null default now();

create table if not exists public.staff_sessions (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_seen_at timestamptz,
  created_ip text
);

create table if not exists public.staff_login_attempts (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid references public.staff(id) on delete set null,
  success boolean not null default false,
  ip text,
  created_at timestamptz not null default now(),
  device_id text,
  pin_fingerprint text
);

create index if not exists staff_sessions_staff_idx on public.staff_sessions (staff_id);
create index if not exists staff_sessions_expires_idx on public.staff_sessions (expires_at);
create index if not exists staff_login_attempts_ip_idx on public.staff_login_attempts (ip, created_at desc);
create index if not exists staff_login_attempts_device_idx on public.staff_login_attempts (device_id, created_at desc);

revoke all on public.staff_sessions from anon, authenticated;
revoke all on public.staff_login_attempts from anon, authenticated;
grant all on public.staff_sessions to service_role;
grant all on public.staff_login_attempts to service_role;
alter table public.staff_sessions enable row level security;
alter table public.staff_login_attempts enable row level security;

create or replace function public.pos_hash_token(p_token text)
returns text language sql immutable set search_path = public, extensions
as $$ select encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') $$;

create or replace function public.pos_request_ip()
returns text language sql stable
as $$ select nullif(split_part(coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''), ',', 1), '') $$;

create or replace function public.pos_request_token()
returns text language sql stable
as $$ select nullif(coalesce(current_setting('request.headers', true)::json->>'x-pos-token', ''), '') $$;

create or replace function public.pos_request_device()
returns text language sql stable
as $$ select nullif(left(coalesce(current_setting('request.headers', true)::json->>'x-pos-device', ''), 64), '') $$;

create or replace function public.pos_try_session(p_token text)
returns table (staff_id uuid, name text, role public.app_role, views text[])
language sql stable security definer set search_path = public, extensions
as $$
  select s.id, s.name, s.role, s.views
  from public.staff_sessions ss join public.staff s on s.id = ss.staff_id
  where p_token is not null and ss.token_hash = public.pos_hash_token(p_token)
    and ss.revoked_at is null and ss.expires_at > now() and s.active limit 1
$$;

create or replace function public.pos_session(p_token text)
returns table (staff_id uuid, name text, role public.app_role, views text[])
language plpgsql stable security definer set search_path = public, extensions
as $$
begin
  return query select * from public.pos_try_session(p_token);
  if not found then raise exception 'SESION_INVALIDA' using errcode = '28000'; end if;
end;
$$;

create or replace function public.pos_has_session()
returns boolean language sql stable security definer set search_path = public, extensions
as $$
  select exists (select 1 from public.pos_try_session(public.pos_request_token()))
    or (auth.uid() is not null and public.has_role(auth.uid(), 'admin'))
$$;

create or replace function public.pos_current_role()
returns public.app_role language sql stable security definer set search_path = public, extensions
as $$
  select coalesce(
    (select role from public.pos_try_session(public.pos_request_token()) limit 1),
    case when auth.uid() is not null and public.has_role(auth.uid(), 'admin') then 'admin'::public.app_role end)
$$;

revoke all on function public.pos_try_session(text) from public;
revoke all on function public.pos_session(text) from public;
grant execute on function public.pos_session(text) to anon, authenticated;
grant execute on function public.pos_has_session() to anon, authenticated;
grant execute on function public.pos_current_role() to anon, authenticated;
grant execute on function public.pos_request_token() to anon, authenticated;

create or replace function public.pos_actor(p_token text)
returns table (staff_id uuid, name text, role public.app_role, views text[])
language plpgsql stable security definer set search_path = public, extensions
as $$
declare v_uid uuid := auth.uid();
begin
  return query select * from public.pos_try_session(p_token);
  if found then return; end if;
  if v_uid is not null and public.has_role(v_uid, 'admin') then
    return query select v_uid,
      coalesce((select u.email from auth.users u where u.id = v_uid), 'Administrador')::text,
      'admin'::public.app_role,
      array['caja','caja_propia','garzon','cocina','inventario','finanzas','admin']::text[];
    return;
  end if;
  raise exception 'SESION_INVALIDA' using errcode = '28000';
end;
$$;

revoke all on function public.pos_actor(text) from public;
grant execute on function public.pos_actor(text) to anon, authenticated;

create or replace function public.pos_can(p_role public.app_role, p_views text[], p_action text)
returns boolean language sql immutable set search_path = public
as $$
  select case when p_role = 'admin' then true
    when p_action = 'cobrar' then ('caja' = any(coalesce(p_views, '{}')) or 'caja_propia' = any(coalesce(p_views, '{}')))
    when p_action in ('anular', 'caja_abrir') then 'caja' = any(coalesce(p_views, '{}'))
    when p_action = 'caja_ajuste' then false
    when p_action = 'linea' then p_role = 'garzon' or 'caja' = any(coalesce(p_views, '{}'))
    else false end
$$;

create or replace function public.pos_authorize(p_token text, p_action text)
returns table (staff_id uuid, name text, role public.app_role, views text[])
language plpgsql stable security definer set search_path = public, extensions
as $$
declare v record;
begin
  select * into v from public.pos_actor(p_token);
  if not public.pos_can(v.role, v.views, p_action) then
    raise exception 'PERMISO_DENEGADO: %', p_action using errcode = '42501';
  end if;
  staff_id := v.staff_id; name := v.name; role := v.role; views := v.views; return next;
end;
$$;

revoke all on function public.pos_authorize(text, text) from public;

drop function if exists public.staff_login(text);
create or replace function public.staff_login(p_pin text)
returns table (token text, expires_at timestamptz, id uuid, name text, role public.app_role, views text[])
language plpgsql volatile security definer set search_path = public, extensions
as $$
declare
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
end;
$$;

revoke all on function public.staff_login(text) from public;
grant execute on function public.staff_login(text) to anon, authenticated;

create or replace function public.staff_logout(p_token text) returns void
language sql volatile security definer set search_path = public, extensions
as $$ update public.staff_sessions set revoked_at = now() where token_hash = public.pos_hash_token(p_token) and revoked_at is null $$;
revoke all on function public.staff_logout(text) from public;
grant execute on function public.staff_logout(text) to anon, authenticated;

create or replace function public.admin_revoke_staff_sessions(p_staff_id uuid) returns int
language plpgsql volatile security definer set search_path = public, extensions
as $$ declare v_count int; begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Solo admin' using errcode = '42501'; end if;
  update public.staff_sessions set revoked_at = now() where staff_id = p_staff_id and revoked_at is null;
  get diagnostics v_count = row_count; return v_count;
end; $$;
revoke all on function public.admin_revoke_staff_sessions(uuid) from public;
grant execute on function public.admin_revoke_staff_sessions(uuid) to authenticated;

create or replace function public.admin_set_staff_pin(p_staff_id uuid, p_pin text) returns void
language plpgsql security definer set search_path = public, extensions
as $$ begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Solo admin' using errcode = '42501'; end if;
  if p_pin !~ '^[0-9]{6,8}$' then raise exception 'PIN 6-8 digitos'; end if;
  if exists (select 1 from public.staff s where s.id <> p_staff_id and s.pin_hash is not null and s.pin_hash = extensions.crypt(p_pin, s.pin_hash)) then raise exception 'PIN en uso'; end if;
  update public.staff set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')) where id = p_staff_id;
  update public.staff_sessions set revoked_at = now() where staff_id = p_staff_id and revoked_at is null;
end; $$;
revoke all on function public.admin_set_staff_pin(uuid, text) from public;
grant execute on function public.admin_set_staff_pin(uuid, text) to authenticated;

-- Checkout function
drop function if exists public.pos_checkout(uuid, text, int, int, int, jsonb, int, text, uuid, text, text);
create or replace function public.pos_checkout(
  p_token text, p_table_id uuid, p_method text, p_discount int, p_tip int,
  p_splits int, p_charges jsonb, p_received int, p_note text, p_idempotency_key text
) returns public.payments language plpgsql security definer set search_path = public, extensions
as $$ declare v_actor record; v_order public.orders; v_table public.restaurant_tables;
  v_subtotal int; v_discount int; v_neto int; v_tip int; v_total int; v_charges_total int;
  v_session_id uuid; v_waiter_id uuid; v_waiter_name text; v_payment public.payments; v_existing public.payments;
begin
  select * into v_actor from public.pos_authorize(p_token, 'cobrar');
  if p_idempotency_key is not null then select * into v_existing from public.payments where idempotency_key = p_idempotency_key; if found then return v_existing; end if; end if;
  select * into v_table from public.restaurant_tables where id = p_table_id for update;
  if not found then raise exception 'Mesa no encontrada'; end if;
  if v_actor.role <> 'admin' and not ('caja' = any(coalesce(v_actor.views, '{}'))) and v_table.waiter_id is not null and v_table.waiter_id <> v_actor.staff_id then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  select * into v_order from public.orders where table_id = p_table_id and status = 'abierta' order by created_at desc limit 1 for update;
  if not found then raise exception 'No hay pedido abierto'; end if;
  select coalesce(sum((ol.unit_price + coalesce((select sum((m->>'price')::int) from jsonb_array_elements(ol.modifiers) m), 0)) * ol.qty), 0) into v_subtotal from public.order_lines ol where ol.order_id = v_order.id;
  v_discount := greatest(0, least(coalesce(p_discount, 0), v_subtotal)); v_neto := v_subtotal - v_discount;
  v_tip := greatest(0, coalesce(p_tip, 0)); v_total := v_neto + v_tip;
  select coalesce(sum((c->>'amount')::int), 0) into v_charges_total from jsonb_array_elements(p_charges) c;
  if abs(v_charges_total - v_total) > 1 then raise exception 'Medios no cuadran'; end if;
  select id into v_session_id from public.cash_sessions where status = 'abierta' order by opened_at desc limit 1;
  v_waiter_id := v_table.waiter_id; select name into v_waiter_name from public.staff where id = v_waiter_id;
  insert into public.payments (order_id, ticket, table_code, method, amount, tip, splits, cash_session_id, discount, tip_percent, received, change_given, note, breakdown, cashier_id, cashier_name, waiter_id, waiter_name, guests, idempotency_key)
  values (v_order.id, v_order.ticket, v_table.code, p_method, v_total, v_tip, greatest(1, coalesce(p_splits, 1)), v_session_id, v_discount, null, p_received, case when p_received is not null then greatest(0, p_received - v_charges_total) else null end, p_note, p_charges, v_actor.staff_id, v_actor.name, v_waiter_id, v_waiter_name, v_table.guests, p_idempotency_key) returning * into v_payment;
  update public.orders set status = 'pagada' where id = v_order.id;
  update public.kitchen_tickets set status = 'entregado' where order_id = v_order.id;
  update public.restaurant_tables set status = 'libre', guests = 0, opened_at = null where id = p_table_id;
  return v_payment;
end; $$;
revoke all on function public.pos_checkout(text, uuid, text, int, int, int, jsonb, int, text, text) from public;
grant execute on function public.pos_checkout(text, uuid, text, int, int, int, jsonb, int, text, text) to anon, authenticated;

drop function if exists public.pos_void_payment(uuid, text, text);
create or replace function public.pos_void_payment(p_token text, p_payment_id uuid, p_reason text) returns public.payments
language plpgsql security definer set search_path = public, extensions
as $$ declare v_actor record; v_payment public.payments; v_table_id uuid; begin
  select * into v_actor from public.pos_authorize(p_token, 'anular');
  if p_reason is null or length(trim(p_reason)) = 0 then raise exception 'Motivo requerido'; end if;
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then raise exception 'No encontrado'; end if;
  if v_payment.voided_at is not null then raise exception 'Ya anulado'; end if;
  update public.payments set voided_at = now(), void_reason = p_reason, voided_by_name = v_actor.name where id = p_payment_id returning * into v_payment;
  if v_payment.order_id is not null then
    update public.orders set status = 'abierta' where id = v_payment.order_id and status = 'pagada';
    select table_id into v_table_id from public.orders where id = v_payment.order_id;
    if v_table_id is not null then update public.restaurant_tables set status = 'ocupada' where id = v_table_id; end if;
  end if;
  return v_payment;
end; $$;
revoke all on function public.pos_void_payment(text, uuid, text) from public;
grant execute on function public.pos_void_payment(text, uuid, text) to anon, authenticated;

drop function if exists public.pos_cash_movement(uuid, text, int, text, uuid, text);
create or replace function public.pos_cash_movement(p_token text, p_session_id uuid, p_kind text, p_amount int, p_reason text, p_category text default null, p_supplier text default null, p_document text default null) returns public.cash_movements
language plpgsql security definer set search_path = public, extensions
as $$ declare v_actor record; v_session public.cash_sessions; v_movement public.cash_movements; begin
  select * into v_actor from public.pos_authorize(p_token, 'caja_ajuste');
  if p_amount <= 0 then raise exception 'Monto > 0'; end if;
  select * into v_session from public.cash_sessions where id = p_session_id;
  if not found or v_session.status <> 'abierta' then raise exception 'Caja no abierta'; end if;
  insert into public.cash_movements (session_id, kind, amount, reason, staff_id, staff_name) values (p_session_id, p_kind, p_amount, p_reason, v_actor.staff_id, v_actor.name) returning * into v_movement;
  begin update public.cash_movements set category = p_category, supplier = p_supplier, document = p_document where id = v_movement.id returning * into v_movement; exception when undefined_column then null; end;
  return v_movement;
end; $$;
revoke all on function public.pos_cash_movement(text, uuid, text, int, text, text, text, text) from public;
grant execute on function public.pos_cash_movement(text, uuid, text, int, text, text, text, text) to anon, authenticated;

drop function if exists public.pos_open_cash_session(int, uuid, text);
create or replace function public.pos_open_cash_session(p_token text, p_opening_amount int) returns public.cash_sessions
language plpgsql security definer set search_path = public, extensions
as $$ declare v_actor record; v_session public.cash_sessions; begin
  select * into v_actor from public.pos_authorize(p_token, 'caja_abrir');
  if exists (select 1 from public.cash_sessions where status = 'abierta') then raise exception 'Ya hay caja abierta'; end if;
  insert into public.cash_sessions (opening_amount, opened_by, opened_by_name) values (greatest(0, coalesce(p_opening_amount, 0)), v_actor.staff_id, v_actor.name) returning * into v_session;
  return v_session;
end; $$;
revoke all on function public.pos_open_cash_session(text, int) from public;
grant execute on function public.pos_open_cash_session(text, int) to anon, authenticated;

drop function if exists public.pos_close_cash_session(uuid, int, int, int, text, uuid, text, int);
create or replace function public.pos_close_cash_session(p_token text, p_session_id uuid, p_counted_cash int, p_counted_card int, p_counted_transfer int, p_notes text, p_expected_cash int) returns public.cash_sessions
language plpgsql security definer set search_path = public, extensions
as $$ declare v_actor record; v_session public.cash_sessions; v_diff int; begin
  select * into v_actor from public.pos_authorize(p_token, 'caja_abrir');
  select * into v_session from public.cash_sessions where id = p_session_id for update;
  if not found or v_session.status <> 'abierta' then raise exception 'No hay caja abierta'; end if;
  v_diff := coalesce(p_counted_cash, 0) - coalesce(p_expected_cash, 0);
  if v_diff <> 0 and (p_notes is null or length(trim(p_notes)) = 0) then raise exception 'Nota requerida para diferencia %', v_diff; end if;
  update public.cash_sessions set status = 'cerrada', closed_at = now(), closed_by = v_actor.staff_id, closed_by_name = v_actor.name, counted_cash = p_counted_cash, counted_card = p_counted_card, counted_transfer = p_counted_transfer, notes = p_notes where id = p_session_id returning * into v_session;
  return v_session;
end; $$;
revoke all on function public.pos_close_cash_session(text, uuid, int, int, int, text, int) from public;
grant execute on function public.pos_close_cash_session(text, uuid, int, int, int, text, int) to anon, authenticated;

drop function if exists public.pos_remove_order_line(uuid, text, text);
create or replace function public.pos_remove_order_line(p_token text, p_line_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, extensions
as $$ declare v_actor record; v_line public.order_lines; v_waiter_id uuid; begin
  select * into v_actor from public.pos_authorize(p_token, 'linea');
  if p_reason is null or length(trim(p_reason)) = 0 then raise exception 'Motivo requerido'; end if;
  select * into v_line from public.order_lines where id = p_line_id for update;
  if not found then raise exception 'Linea no encontrada'; end if;
  select t.waiter_id into v_waiter_id from public.orders o join public.restaurant_tables t on t.id = o.table_id where o.id = v_line.order_id;
  if v_actor.role = 'garzon' and not ('caja' = any(coalesce(v_actor.views, '{}'))) and v_waiter_id is not null and v_waiter_id <> v_actor.staff_id then raise exception 'PERMISO_DENEGADO' using errcode = '42501'; end if;
  insert into public.order_line_removals (order_id, line_name, qty, unit_price, was_sent, reason, removed_by_name) values (v_line.order_id, v_line.name, v_line.qty, v_line.unit_price, v_line.sent, p_reason, v_actor.name);
  delete from public.order_lines where id = p_line_id;
end; $$;
revoke all on function public.pos_remove_order_line(text, uuid, text) from public;
grant execute on function public.pos_remove_order_line(text, uuid, text) to anon, authenticated;

-- Close anonymous reads
do $$ declare t text; begin
  foreach t in array array['payments','cash_sessions','cash_movements','shift_handovers','order_line_removals','inventory_items','inventory_movements','menu_item_recipes','finance_settings','printer_profiles','print_jobs'] loop
    if to_regclass(format('public.%I', t)) is null then continue; end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "pos acceso local" on public.%I', t);
    execute format('drop policy if exists "pos lectura" on public.%I', t);
    execute format('drop policy if exists "finanzas acceso local" on public.%I', t);
    execute format('drop policy if exists "impresoras acceso local" on public.%I', t);
    execute format('drop policy if exists "print jobs acceso local" on public.%I', t);
    execute format('drop policy if exists "pos lectura con turno" on public.%I', t);
    execute format('create policy "pos lectura con turno" on public.%I for select to anon, authenticated using (public.pos_has_session())', t);
  end loop;
end $$;

do $$ declare t text; begin
  foreach t in array array['inventory_items','inventory_movements','menu_item_recipes','finance_settings','printer_profiles','print_jobs'] loop
    if to_regclass(format('public.%I', t)) is null then continue; end if;
    execute format('drop policy if exists "pos escritura con turno" on public.%I', t);
    execute format('create policy "pos escritura con turno" on public.%I for all to anon, authenticated using (public.pos_has_session()) with check (public.pos_has_session())', t);
  end loop;
end $$;

do $$ declare t text; begin
  foreach t in array array['payments','cash_sessions','cash_movements','order_line_removals'] loop
    execute format('revoke insert, update, delete on public.%I from anon, authenticated', t);
  end loop;
end $$;

drop policy if exists "pos escritura con turno" on public.shift_handovers;
create policy "pos escritura con turno" on public.shift_handovers for insert to anon, authenticated with check (public.pos_has_session());

do $$ declare t text; begin
  foreach t in array array['sections','restaurant_tables','orders','order_lines','kitchen_tickets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "pos acceso local" on public.%I', t);
    execute format('drop policy if exists "pos operacion con turno" on public.%I', t);
    execute format('create policy "pos operacion con turno" on public.%I for all to anon, authenticated using (public.pos_has_session()) with check (public.pos_has_session())', t);
  end loop;
end $$;

alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
drop policy if exists "pos acceso local" on public.menu_categories;
drop policy if exists "carta publica categorias" on public.menu_categories;
create policy "carta publica categorias" on public.menu_categories for select to anon, authenticated using (true);
drop policy if exists "menu escritura con turno" on public.menu_categories;
create policy "menu escritura con turno" on public.menu_categories for all to anon, authenticated using (public.pos_has_session()) with check (public.pos_has_session());
drop policy if exists "pos acceso local" on public.menu_items;
drop policy if exists "carta publica items" on public.menu_items;
create policy "carta publica items" on public.menu_items for select to anon, authenticated using (available or public.pos_has_session());
drop policy if exists "menu escritura con turno" on public.menu_items;
create policy "menu escritura con turno" on public.menu_items for all to anon, authenticated using (public.pos_has_session()) with check (public.pos_has_session());

do $$ declare v text; begin
  foreach v in array array['v_finance_daily','v_finance_products'] loop
    if to_regclass(format('public.%I', v)) is null then continue; end if;
    execute format('revoke all on public.%I from anon, authenticated', v);
  end loop;
end $$;

drop function if exists public.staff_roster();
create or replace function public.staff_roster(p_token text default null)
returns table (id uuid, name text, role public.app_role)
language plpgsql stable security definer set search_path = public, extensions
as $$ declare v_actor record; begin
  select * into v_actor from public.pos_session(coalesce(p_token, public.pos_request_token()));
  if v_actor.role = 'admin' then
    return query select s.id, s.name, s.role from public.staff s where s.active order by s.name;
  else
    return query select s.id, s.name, s.role from public.staff s where s.active and s.role in ('garzon', 'admin') order by s.name;
  end if;
end; $$;
revoke all on function public.staff_roster(text) from public;
grant execute on function public.staff_roster(text) to anon, authenticated;