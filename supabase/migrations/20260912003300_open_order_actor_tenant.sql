-- La sucursal del pedido debe derivarse del empleado autenticado, no sólo de
-- un header del cliente. Esto evita cruces bajo concurrencia o headers stale.
create or replace function public.pos_open_order(
  p_token text,
  p_table_id uuid,
  p_order_id uuid default null,
  p_ticket text default null
)
returns public.orders
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_actor record;
  v_order public.orders;
  v_ticket text;
  v_staff_sucursal uuid;
  v_table_sucursal uuid;
begin
  select * into v_actor from public.pos_authorize(p_token, 'linea');
  perform set_config('app.pos_staff_id', v_actor.staff_id::text, true);
  select s.sucursal_id into v_staff_sucursal from public.staff s where s.id = v_actor.staff_id;
  select t.sucursal_id into v_table_sucursal from public.restaurant_tables t where t.id = p_table_id;
  if p_table_id is null or v_table_sucursal is null then raise exception 'Falta la mesa'; end if;
  if v_staff_sucursal is distinct from v_table_sucursal then
    raise exception 'La mesa pertenece a otro local' using errcode = '42501';
  end if;

  select * into v_order from public.orders
  where table_id = p_table_id and status = 'abierta'
  order by created_at asc, id asc limit 1;
  if found then return v_order; end if;

  v_ticket := coalesce(nullif(btrim(coalesce(p_ticket, '')), ''), '#' || lpad(((extract(epoch from now())::bigint) % 100000)::text, 5, '0'));
  begin
    insert into public.orders (id, table_id, ticket, status, waiter_id, waiter_name, sucursal_id)
    values (coalesce(p_order_id, gen_random_uuid()), p_table_id, v_ticket, 'abierta', v_actor.staff_id, v_actor.name, v_staff_sucursal)
    returning * into v_order;
  exception when unique_violation then
    select * into v_order from public.orders
    where table_id = p_table_id and status = 'abierta'
    order by created_at asc, id asc limit 1;
    if not found then raise; end if;
  end;
  return v_order;
end;
$$;

revoke all on function public.pos_open_order(text, uuid, uuid, text) from public;
grant execute on function public.pos_open_order(text, uuid, uuid, text) to anon, authenticated;
