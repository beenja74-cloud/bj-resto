-- Evita acceder a campos de otra tabla desde el trigger genérico y permite
-- movimientos/caja sólo cuando la RPC ya validó un token POS o hay sesión admin.
create or replace function public.pos_hereda_sucursal()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare v_suc uuid;
begin
  if tg_table_name = 'order_lines' then
    if new.order_id is not null then
      select o.sucursal_id into v_suc from public.orders o where o.id = new.order_id;
    end if;
  elsif tg_table_name = 'cash_movements' then
    if new.session_id is not null then
      select s.sucursal_id into v_suc from public.cash_sessions s where s.id = new.session_id;
    end if;
  end if;
  new.sucursal_id := coalesce(v_suc, new.sucursal_id, public.pos_sucursal_actual());
  return new;
end;
$$;

create or replace function public.pos_cash_movement_guard()
returns trigger
language plpgsql security definer set search_path = public, extensions
as $$
declare v_status text;
begin
  if nullif(current_setting('app.pos_staff_id', true), '') is null
     and not public.pos_session_can_view_any(array['caja','finanzas','admin']) then
    raise exception 'Sin permiso para mover dinero de la caja';
  end if;
  if new.session_id is null then raise exception 'El movimiento debe indicar la caja'; end if;
  select status into v_status from public.cash_sessions where id = new.session_id;
  if v_status is null then raise exception 'La caja indicada no existe'; end if;
  if v_status <> 'abierta' then raise exception 'La caja ya está cerrada: no admite movimientos'; end if;
  if coalesce(new.amount, 0) = 0 then raise exception 'El monto del movimiento no puede ser cero'; end if;
  return new;
end;
$$;

create or replace function public.pos_cash_movement(
  p_token text, p_session_id uuid, p_kind text, p_amount int, p_reason text,
  p_category text default null, p_supplier text default null, p_document text default null,
  p_client_key text default null
) returns public.cash_movements
language plpgsql security definer set search_path = public, extensions
as $$
declare v_actor record; v_session public.cash_sessions; v_movement public.cash_movements;
begin
  select * into v_actor from public.pos_authorize(p_token, 'caja_ajuste');
  perform set_config('app.pos_staff_id', v_actor.staff_id::text, true);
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
  update public.cash_movements set category = p_category, supplier = p_supplier, document = p_document where id = v_movement.id returning * into v_movement;
  return v_movement;
end;
$$;

grant execute on function public.pos_cash_movement(text, uuid, text, integer, text, text, text, text, text) to anon, authenticated;
