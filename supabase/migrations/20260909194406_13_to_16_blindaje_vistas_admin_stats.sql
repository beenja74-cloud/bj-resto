-- ===== 13_pos-blindaje.sql =====
alter table public.payments add column if not exists idempotency_key text;
alter table public.payments add column if not exists voided_at timestamptz;
alter table public.payments add column if not exists voided_by_name text;
alter table public.payments add column if not exists void_reason text;

create unique index if not exists payments_idempotency_key_idx
  on public.payments (idempotency_key) where idempotency_key is not null;

alter table public.payments drop constraint if exists payments_amount_check;
alter table public.payments add constraint payments_amount_check check (amount >= 0);
alter table public.payments drop constraint if exists payments_tip_check;
alter table public.payments add constraint payments_tip_check check (tip >= 0);
alter table public.payments drop constraint if exists payments_splits_check;
alter table public.payments add constraint payments_splits_check check (splits >= 1);
alter table public.payments drop constraint if exists payments_discount_check;
alter table public.payments add constraint payments_discount_check check (discount >= 0);

alter table public.cash_sessions drop constraint if exists cash_sessions_opening_check;
alter table public.cash_sessions add constraint cash_sessions_opening_check check (opening_amount >= 0);

alter table public.cash_movements drop constraint if exists cash_movements_amount_check;
alter table public.cash_movements add constraint cash_movements_amount_check check (amount > 0);

do $$ declare t text; begin
  foreach t in array array['payments', 'cash_sessions', 'cash_movements'] loop
    execute format('revoke insert, update, delete on public.%I from anon, authenticated', t);
    execute format('drop policy if exists "pos acceso local" on public.%I', t);
    execute format('drop policy if exists "pos lectura" on public.%I', t);
    execute format('create policy "pos lectura" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end $$;

-- ===== 14_pos-vistas-rls.sql =====
create or replace function public.pos_session_can_view(p_view text)
returns boolean language plpgsql stable security definer set search_path = public, extensions
as $$ declare v record; begin
  select * into v from public.pos_try_session(public.pos_request_token());
  if found then
    if v.role = 'admin' then return true; end if;
    if p_view = any(coalesce(v.views, '{}')) then return true; end if;
  end if;
  if auth.uid() is not null and public.has_role(auth.uid(), 'admin') then return true; end if;
  return false;
end; $$;
revoke all on function public.pos_session_can_view(text) from public;
grant execute on function public.pos_session_can_view(text) to anon, authenticated;

create or replace function public.pos_session_can_view_any(p_views text[])
returns boolean language sql stable security definer set search_path = public, extensions
as $$ select exists (select 1 from unnest(p_views) as v(view_key) where public.pos_session_can_view(v.view_key)) $$;
revoke all on function public.pos_session_can_view_any(text[]) from public;
grant execute on function public.pos_session_can_view_any(text[]) to anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['payments','cash_sessions','cash_movements','shift_handovers','order_line_removals'] loop
    if to_regclass(format('public.%I', t)) is null then continue; end if;
    execute format('drop policy if exists "pos lectura con turno" on public.%I', t);
    execute format('drop policy if exists "pos lectura por vista" on public.%I', t);
    execute format($f$ create policy "pos lectura por vista" on public.%I for select to anon, authenticated using (public.pos_session_can_view_any(array['caja','caja_propia','cortes','dashboard','finanzas'])) $f$, t);
  end loop;
end $$;

do $$ begin
  if to_regclass('public.finance_settings') is null then return; end if;
  drop policy if exists "pos lectura con turno" on public.finance_settings;
  drop policy if exists "pos escritura con turno" on public.finance_settings;
  drop policy if exists "pos lectura por vista" on public.finance_settings;
  drop policy if exists "pos escritura por vista" on public.finance_settings;
  create policy "pos lectura por vista" on public.finance_settings for select to anon, authenticated using (public.pos_session_can_view('finanzas'));
  create policy "pos escritura por vista" on public.finance_settings for all to anon, authenticated using (public.pos_session_can_view('finanzas')) with check (public.pos_session_can_view('finanzas'));
end $$;

do $$ declare t text; begin
  foreach t in array array['inventory_items','inventory_movements','menu_item_recipes'] loop
    if to_regclass(format('public.%I', t)) is null then continue; end if;
    execute format('drop policy if exists "pos lectura con turno" on public.%I', t);
    execute format('drop policy if exists "pos escritura con turno" on public.%I', t);
    execute format('drop policy if exists "pos lectura por vista" on public.%I', t);
    execute format('drop policy if exists "pos escritura por vista" on public.%I', t);
    execute format($f$ create policy "pos lectura por vista" on public.%I for select to anon, authenticated using (public.pos_session_can_view_any(array['inventario','inventario_ver'])) $f$, t);
    execute format($f$ create policy "pos escritura por vista" on public.%I for all to anon, authenticated using (public.pos_session_can_view('inventario')) with check (public.pos_session_can_view('inventario')) $f$, t);
  end loop;
end $$;

do $$ begin
  if to_regclass('public.printer_profiles') is not null then
    drop policy if exists "pos lectura con turno" on public.printer_profiles;
    drop policy if exists "pos escritura con turno" on public.printer_profiles;
    drop policy if exists "pos lectura por vista" on public.printer_profiles;
    drop policy if exists "pos escritura por vista" on public.printer_profiles;
    create policy "pos lectura por vista" on public.printer_profiles for select to anon, authenticated using (public.pos_has_session());
    create policy "pos escritura por vista" on public.printer_profiles for all to anon, authenticated using (public.pos_session_can_view('impresoras')) with check (public.pos_session_can_view('impresoras'));
  end if;
end $$;

-- ===== 15_pos-admin-sin-pin.sql =====
create or replace function public.pos_actor(p_token text)
returns table (staff_id uuid, name text, role public.app_role, views text[])
language plpgsql stable security definer set search_path = public, extensions
as $$ declare v_uid uuid := auth.uid(); begin
  return query select * from public.pos_try_session(p_token);
  if found then return; end if;
  if v_uid is not null and public.has_role(v_uid, 'admin') then
    return query select v_uid, coalesce((select u.email from auth.users u where u.id = v_uid), 'Administrador')::text, 'admin'::public.app_role, array['caja','caja_propia','garzon','cocina','inventario','finanzas','admin']::text[];
    return;
  end if;
  raise exception 'SESION_INVALIDA' using errcode = '28000';
end; $$;
revoke all on function public.pos_actor(text) from public;
grant execute on function public.pos_actor(text) to anon, authenticated;

create or replace function public.pos_authorize(p_token text, p_action text)
returns table (staff_id uuid, name text, role public.app_role, views text[])
language plpgsql stable security definer set search_path = public, extensions
as $$ declare v record; begin
  select * into v from public.pos_actor(p_token);
  if not public.pos_can(v.role, v.views, p_action) then
    raise exception 'PERMISO_DENEGADO: %', p_action using errcode = '42501';
  end if;
  staff_id := v.staff_id; name := v.name; role := v.role; views := v.views; return next;
end; $$;
revoke all on function public.pos_authorize(text, text) from public;
grant execute on function public.pos_authorize(text, text) to anon, authenticated;

-- ===== 16_pos-garzones-stats.sql =====
drop function if exists public.staff_roster();
drop function if exists public.staff_roster(text);
create or replace function public.staff_roster(p_token text default null)
returns table (id uuid, name text, role public.app_role)
language plpgsql stable security definer set search_path = public, extensions
as $$ declare v_actor record; begin
  select * into v_actor from public.pos_actor(coalesce(p_token, public.pos_request_token()));
  if v_actor.role = 'admin' then
    return query select s.id, s.name, s.role from public.staff s where s.active order by s.name;
  else
    return query select s.id, s.name, s.role from public.staff s where s.active and s.role in ('garzon', 'admin') order by s.name;
  end if;
end; $$;
revoke all on function public.staff_roster(text) from public;
grant execute on function public.staff_roster(text) to anon, authenticated;

create or replace function public.staff_stats(p_days integer default 15, p_token text default null)
returns table (waiter_id uuid, name text, mesas bigint, ventas numeric, propinas numeric, comensales bigint, ticket_promedio numeric, minutos_promedio numeric, minutos_minimo integer, minutos_maximo integer, propina_porcentaje numeric)
language plpgsql stable security definer set search_path = public, extensions
as $$ declare v_actor record; v_days integer := greatest(1, least(coalesce(p_days, 15), 120)); begin
  select * into v_actor from public.pos_actor(coalesce(p_token, public.pos_request_token()));
  return query
  with base as (
    select p.waiter_id, coalesce(s.name, p.waiter_name, 'Garzón') as waiter_name,
      coalesce(p.amount, 0)::numeric as amount, coalesce(p.tip, 0)::numeric as tip,
      coalesce(p.guests, 0)::bigint as guests, p.service_minutes
    from public.payments p left join public.staff s on s.id = p.waiter_id
    where p.waiter_id is not null and p.created_at >= (now() - make_interval(days => v_days - 1))::date
      and (v_actor.role = 'admin' or p.waiter_id = v_actor.staff_id)
  )
  select b.waiter_id, min(b.waiter_name) as name, count(*)::bigint as mesas,
    sum(b.amount) as ventas, sum(b.tip) as propinas, sum(b.guests)::bigint as comensales,
    round(sum(b.amount) / nullif(count(*), 0)) as ticket_promedio,
    round(avg(b.service_minutes) filter (where b.service_minutes > 0)) as minutos_promedio,
    min(b.service_minutes) filter (where b.service_minutes > 0) as minutos_minimo,
    max(b.service_minutes) filter (where b.service_minutes > 0) as minutos_maximo,
    round((sum(b.tip) * 100.0) / nullif(sum(b.amount), 0), 1) as propina_porcentaje
  from base b group by b.waiter_id order by sum(b.tip) desc;
end; $$;
revoke all on function public.staff_stats(integer, text) from public;
grant execute on function public.staff_stats(integer, text) to anon, authenticated;