-- Permite al superadmin de plataforma operar pedidos sólo en la sucursal activa.
-- No crea un empleado operativo ni bypassa el aislamiento de tenant/sucursal.

create or replace function public.pos_open_order(
  p_token text,
  p_table_id uuid,
  p_order_id uuid default null,
  p_ticket text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_actor record;
  v_order public.orders;
  v_ticket text;
  v_staff_sucursal uuid;
  v_table_sucursal uuid;
begin
  select t.sucursal_id into v_table_sucursal
    from public.restaurant_tables t
   where t.id = p_table_id;

  if p_table_id is null or v_table_sucursal is null then
    raise exception 'Falta la mesa';
  end if;

  if public.saas_es_superadmin() then
    v_staff_sucursal := public.pos_actor_sucursal();
    if v_staff_sucursal is distinct from v_table_sucursal then
      raise exception 'La mesa pertenece a otro local' using errcode = '42501';
    end if;
  else
    select * into v_actor from public.pos_authorize(p_token, 'linea');
    perform set_config('app.pos_staff_id', v_actor.staff_id::text, true);
    select s.sucursal_id into v_staff_sucursal
      from public.staff s
     where s.id = v_actor.staff_id;
    if v_staff_sucursal is distinct from v_table_sucursal then
      raise exception 'La mesa pertenece a otro local' using errcode = '42501';
    end if;
  end if;

  select * into v_order
    from public.orders
   where table_id = p_table_id and status = 'abierta'
   order by created_at asc, id asc
   limit 1;

  if found then
    update public.restaurant_tables
       set waiter_id = coalesce(waiter_id, v_order.waiter_id)
     where id = p_table_id and waiter_id is null;
    return v_order;
  end if;

  v_ticket := coalesce(nullif(btrim(coalesce(p_ticket, '')), ''), '#' || lpad(((extract(epoch from now())::bigint) % 100000)::text, 5, '0'));
  begin
    insert into public.orders (id, table_id, ticket, status, waiter_id, waiter_name, sucursal_id)
    values (
      coalesce(p_order_id, gen_random_uuid()),
      p_table_id,
      v_ticket,
      'abierta',
      case when public.saas_es_superadmin() then null else v_actor.staff_id end,
      case when public.saas_es_superadmin() then 'Superadmin' else v_actor.name end,
      v_staff_sucursal
    )
    returning * into v_order;
  exception when unique_violation then
    select * into v_order
      from public.orders
     where table_id = p_table_id and status = 'abierta'
     order by created_at asc, id asc
     limit 1;
    if not found then raise; end if;
  end;

  update public.restaurant_tables
     set waiter_id = coalesce(waiter_id, v_order.waiter_id)
   where id = p_table_id and waiter_id is null;
  return v_order;
end;
$$;

grant execute on function public.pos_open_order(text, uuid, uuid, text) to anon, authenticated;

create or replace function public.pos_order_line_create(
  p_token text,
  p_order_id uuid,
  p_item_id uuid,
  p_qty integer,
  p_modifiers jsonb default '[]'::jsonb,
  p_seat integer default null,
  p_client_key text default null
)
returns public.order_lines
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_actor record;
  v_order public.orders;
  v_item public.menu_items;
  v_line public.order_lines;
  v_existing public.order_lines;
  v_sucursal uuid;
begin
  if public.saas_es_superadmin() then
    v_sucursal := public.pos_actor_sucursal();
    if v_sucursal is null then
      raise exception 'Sucursal operativa no resuelta' using errcode = '42501';
    end if;
  else
    select * into v_actor from public.pos_authorize(p_token, 'linea');
    select s.sucursal_id into v_sucursal
      from public.staff s
     where s.id = v_actor.staff_id;
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if v_order.sucursal_id is distinct from v_sucursal then
    raise exception 'El pedido pertenece a otro local' using errcode = '42501';
  end if;

  if p_client_key is not null then
    select * into v_existing
      from public.order_lines
     where sucursal_id = v_sucursal and client_key = p_client_key;
    if found then return v_existing; end if;
  end if;

  select * into v_item
    from public.menu_items
   where id = p_item_id
     and (sucursal_id = v_sucursal or sucursal_id is null)
     and available = true;
  if not found then raise exception 'Producto no disponible'; end if;
  if coalesce(p_qty, 0) <= 0 then raise exception 'Cantidad inválida'; end if;

  insert into public.order_lines(order_id, item_id, name, qty, unit_price, modifiers, seat, sucursal_id, client_key)
  values (v_order.id, v_item.id, v_item.name, p_qty, greatest(0, coalesce(v_item.price, 0)), coalesce(p_modifiers, '[]'::jsonb), p_seat, v_sucursal, p_client_key)
  on conflict (sucursal_id, client_key) where client_key is not null do nothing
  returning * into v_line;

  if not found and p_client_key is not null then
    select * into v_line from public.order_lines where sucursal_id = v_sucursal and client_key = p_client_key;
  end if;
  return v_line;
end;
$$;

grant execute on function public.pos_order_line_create(text, uuid, uuid, integer, jsonb, integer, text) to anon, authenticated;
