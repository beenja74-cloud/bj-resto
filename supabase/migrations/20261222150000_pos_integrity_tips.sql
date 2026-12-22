begin;

-- Las líneas anuladas no se eliminan: permanecen como evidencia auditable y el
-- checkout sólo suma las que siguen activas.
alter table public.order_lines
  add column if not exists annulled_at timestamptz,
  add column if not exists annulled_by_name text,
  add column if not exists annul_reason text;

alter table public.order_line_removals
  add column if not exists line_id uuid,
  add column if not exists removed_by_id uuid,
  add column if not exists removed_at timestamptz not null default now();

create index if not exists order_lines_active_order_idx
  on public.order_lines (order_id, created_at)
  where annulled_at is null;

create index if not exists order_line_removals_line_idx
  on public.order_line_removals (line_id, removed_at desc);

-- Mantiene el contrato vigente, pero evita perder la línea original. Una línea
-- entregada requiere una operación financiera/autorizada distinta de esta
-- anulación operativa para no desaparecer del cobro.
create or replace function public.pos_remove_order_line(
  p_token text,
  p_line_id uuid,
  p_reason text
) returns void
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_actor record;
  v_line public.order_lines;
  v_waiter_id uuid;
begin
  select * into v_actor from public.pos_authorize(p_token, 'linea');
  if not found then
    raise exception 'SESION_INVALIDA: vuelve a ingresar con tu PIN' using errcode = '28000';
  end if;
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'Motivo requerido';
  end if;

  select * into v_line
    from public.order_lines
   where id = p_line_id
   for update;
  if not found then raise exception 'Linea no encontrada'; end if;
  if v_line.annulled_at is not null then raise exception 'La línea ya está anulada'; end if;
  if v_line.delivered_at is not null then
    raise exception 'PRODUCTO_ENTREGADO_NO_ANULABLE: requiere un ajuste autorizado';
  end if;

  select t.waiter_id into v_waiter_id
    from public.orders o
    join public.restaurant_tables t on t.id = o.table_id
   where o.id = v_line.order_id;
  if v_actor.role = 'garzon'
     and not ('caja' = any(coalesce(v_actor.views, '{}')))
     and v_waiter_id is not null
     and v_waiter_id <> v_actor.staff_id then
    raise exception 'PERMISO_DENEGADO' using errcode = '42501';
  end if;

  insert into public.order_line_removals (
    order_id, line_id, line_name, qty, unit_price, was_sent, reason,
    removed_by_id, removed_by_name
  ) values (
    v_line.order_id, v_line.id, v_line.name, v_line.qty, v_line.unit_price,
    v_line.sent, left(trim(p_reason), 500), v_actor.staff_id, v_actor.name
  );

  update public.order_lines
     set annulled_at = now(),
         annulled_by_name = v_actor.name,
         annul_reason = left(trim(p_reason), 500)
   where id = p_line_id;
end;
$$;

revoke all on function public.pos_remove_order_line(text, uuid, text) from public;
grant execute on function public.pos_remove_order_line(text, uuid, text) to anon, authenticated;

-- Reinstala el checkout efectivo con dos garantías críticas: las líneas
-- anuladas no suman y una propina no depende de que exista garzón asignado.
create or replace function public.pos_checkout(
  p_token text, p_table_id uuid, p_method text, p_discount int, p_tip int,
  p_splits int, p_charges jsonb, p_received int, p_note text, p_idempotency_key text
) returns public.payments
language plpgsql
security definer
set search_path = public, extensions, pg_temp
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
  if not found then
    raise exception 'SESION_INVALIDA: vuelve a ingresar con tu PIN' using errcode = '28000';
  end if;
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
    from public.order_lines ol
   where ol.order_id = v_order.id
     and ol.annulled_at is null;

  v_discount := greatest(0, least(coalesce(p_discount, 0), v_subtotal));
  v_neto := v_subtotal - v_discount;
  v_tip := greatest(0, coalesce(p_tip, 0));
  v_total := v_neto + v_tip;

  if p_method not in ('efectivo', 'tarjeta', 'transferencia') then
    raise exception 'Medio de pago inválido';
  end if;
  if exists (
    select 1
      from jsonb_array_elements(coalesce(p_charges, '[]'::jsonb)) c
     where c->>'method' not in ('efectivo', 'tarjeta', 'transferencia')
        or coalesce((c->>'amount')::int, -1) < 0
  ) then
    raise exception 'Monto de medio inválido';
  end if;

  select coalesce(sum((c->>'amount')::int), 0)
    into v_charges_total
    from jsonb_array_elements(coalesce(p_charges, '[]'::jsonb)) c;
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
  update public.restaurant_tables
     set status = 'libre', guests = 0, opened_at = null, waiter_id = null
   where id = p_table_id;
  return v_payment;
end;
$$;

revoke all on function public.pos_checkout(text, uuid, text, int, int, int, jsonb, int, text, text) from public;
grant execute on function public.pos_checkout(text, uuid, text, int, int, int, jsonb, int, text, text) to anon, authenticated;

commit;
