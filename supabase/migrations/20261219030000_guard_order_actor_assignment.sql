
create or replace function public.pos_order_line_create(
  p_token text,
  p_order_id uuid,
  p_item_id uuid,
  p_qty integer,
  p_modifiers jsonb default '[]'::jsonb,
  p_seat integer default null,
  p_client_key text default null
) returns public.order_lines
language plpgsql security definer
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
    if v_sucursal is null then raise exception 'Sucursal operativa no resuelta' using errcode = '42501'; end if;
  else
    select * into v_actor from public.pos_authorize(p_token, 'linea');
    if not found or v_actor.staff_id is null then
      raise exception 'SESION_INVALIDA: vuelve a ingresar con tu PIN' using errcode = '28000';
    end if;
    select s.sucursal_id into v_sucursal from public.staff s where s.id = v_actor.staff_id;
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if v_order.sucursal_id is distinct from v_sucursal then raise exception 'El pedido pertenece a otro local' using errcode = '42501'; end if;
  if p_client_key is not null then
    select * into v_existing from public.order_lines where sucursal_id = v_sucursal and client_key = p_client_key;
    if found then return v_existing; end if;
  end if;
  select * into v_item from public.menu_items where id = p_item_id and (sucursal_id = v_sucursal or sucursal_id is null) and available = true;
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

grant execute on function public.pos_order_line_create(text, uuid, uuid, integer, jsonb, integer, text) to anon, authenticated, service_role;
