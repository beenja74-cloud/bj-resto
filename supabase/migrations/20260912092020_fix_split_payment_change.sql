-- Corrige el vuelto de pagos segmentados.
-- Las migraciones históricas calculaban el vuelto contra el total del cobro,
-- aunque p_received representa sólo el efectivo recibido. La fuente correcta
-- es el tramo de efectivo dentro de breakdown.

create or replace function public.pos_checkout(
  p_token text, p_table_id uuid, p_method text, p_discount int, p_tip int,
  p_splits int, p_charges jsonb, p_received int, p_note text, p_idempotency_key text
) returns public.payments
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_actor record;
  v_order public.orders;
  v_table public.restaurant_tables;
  v_subtotal int;
  v_discount int;
  v_neto int;
  v_tip int;
  v_total int;
  v_charges_total int;
  v_cash_total int;
  v_session_id uuid;
  v_waiter_id uuid;
  v_waiter_name text;
  v_payment public.payments;
  v_existing public.payments;
begin
  select * into v_actor from public.pos_authorize(p_token, 'cobrar');
  if p_idempotency_key is not null then
    select * into v_existing from public.payments where idempotency_key = p_idempotency_key;
    if found then return v_existing; end if;
  end if;

  select * into v_table from public.restaurant_tables where id = p_table_id for update;
  if not found then raise exception 'Mesa no encontrada'; end if;
  if v_actor.role <> 'admin'
     and not ('caja' = any(coalesce(v_actor.views, '{}')))
     and v_table.waiter_id is not null
     and v_table.waiter_id <> v_actor.staff_id then
    raise exception 'PERMISO_DENEGADO' using errcode = '42501';
  end if;

  select * into v_order from public.orders
   where table_id = p_table_id and status = 'abierta'
   order by created_at desc limit 1 for update;
  if not found then raise exception 'No hay pedido abierto'; end if;

  select coalesce(sum((ol.unit_price + coalesce((select sum((m->>'price')::int)
    from jsonb_array_elements(ol.modifiers) m), 0)) * ol.qty), 0)
    into v_subtotal
    from public.order_lines ol where ol.order_id = v_order.id;

  v_discount := greatest(0, least(coalesce(p_discount, 0), v_subtotal));
  v_neto := v_subtotal - v_discount;
  v_tip := greatest(0, coalesce(p_tip, 0));
  v_total := v_neto + v_tip;

  select coalesce(sum((c->>'amount')::int), 0)
    into v_charges_total from jsonb_array_elements(coalesce(p_charges, '[]'::jsonb)) c;
  select coalesce(sum((c->>'amount')::int), 0)
    into v_cash_total
    from jsonb_array_elements(coalesce(p_charges, '[]'::jsonb)) c
   where c->>'method' = 'efectivo';
  if abs(v_charges_total - v_total) > 1 then raise exception 'Medios no cuadran'; end if;

  select id into v_session_id from public.cash_sessions
   where status = 'abierta' and sucursal_id = v_table.sucursal_id
   order by opened_at desc limit 1;
  v_waiter_id := coalesce(v_table.waiter_id, v_order.waiter_id);
  select name into v_waiter_name from public.staff where id = v_waiter_id;
  v_waiter_name := coalesce(v_waiter_name, v_order.waiter_name);
  if v_tip > 0 and v_waiter_id is null then
    raise exception 'PROPINA_SIN_GARZON: asigna un garzón a la mesa o pide ayuda al administrador.' using errcode = '42501';
  end if;

  insert into public.payments (
    order_id, ticket, table_code, method, amount, tip, splits, cash_session_id,
    discount, tip_percent, received, change_given, note, breakdown, cashier_id,
    cashier_name, waiter_id, waiter_name, guests, idempotency_key
  ) values (
    v_order.id, v_order.ticket, v_table.code, p_method, v_total, v_tip,
    greatest(1, coalesce(p_splits, 1)), v_session_id, v_discount, null, p_received,
    case when p_received is not null then greatest(0, p_received - v_cash_total) else null end,
    p_note, p_charges, v_actor.staff_id, v_actor.name, v_waiter_id, v_waiter_name,
    v_table.guests, p_idempotency_key
  ) returning * into v_payment;

  update public.orders set status = 'pagada' where id = v_order.id;
  update public.kitchen_tickets set status = 'entregado' where order_id = v_order.id;
  update public.restaurant_tables set status = 'libre', guests = 0, opened_at = null, waiter_id = null where id = p_table_id;
  return v_payment;
end;
$$;

revoke all on function public.pos_checkout(text, uuid, text, int, int, int, jsonb, int, text, text) from public;
grant execute on function public.pos_checkout(text, uuid, text, int, int, int, jsonb, int, text, text) to anon, authenticated;
