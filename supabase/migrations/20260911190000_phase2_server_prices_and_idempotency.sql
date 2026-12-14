-- Fase 2: idempotencia uniforme y autoridad de precios en servidor.
-- Los precios efectivos de las líneas se resuelven desde menu_items dentro de PostgreSQL.
-- No se confían precios enviados por navegador ni por cola offline.

alter table public.orders add column if not exists client_key text;
alter table public.order_lines add column if not exists client_key text;

create unique index if not exists orders_client_key_by_branch_idx
  on public.orders (sucursal_id, client_key)
  where client_key is not null;

create unique index if not exists order_lines_client_key_by_branch_idx
  on public.order_lines (sucursal_id, client_key)
  where client_key is not null;

-- Las tablas que ya tenían claves de cliente quedan aisladas por sucursal.
drop index if exists public.cash_movements_client_key_idx;
drop index if exists public.cash_sessions_client_key_idx;
drop index if exists public.cash_sessions_close_key_idx;
create unique index if not exists cash_movements_client_key_by_branch_idx
  on public.cash_movements (sucursal_id, client_key)
  where client_key is not null;
create unique index if not exists cash_sessions_client_key_by_branch_idx
  on public.cash_sessions (sucursal_id, client_key)
  where client_key is not null;
create unique index if not exists cash_sessions_close_key_by_branch_idx
  on public.cash_sessions (sucursal_id, close_key)
  where close_key is not null;

create or replace function public.pos_apply_server_menu_price()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_item public.menu_items;
begin
  if new.item_id is null then
    return new;
  end if;

  select * into v_item
    from public.menu_items
   where id = new.item_id
     and (sucursal_id = new.sucursal_id or sucursal_id is null)
   for share;

  if not found then
    raise exception 'PRODUCTO_FUERA_DE_SUCURSAL' using errcode = '23514';
  end if;

  -- El navegador sólo propone item_id, cantidad y modificadores.
  -- Nombre y precio base vienen de la carta del servidor.
  new.name := v_item.name;
  new.unit_price := greatest(0, coalesce(v_item.price, 0));
  return new;
end;
$$;

drop trigger if exists trg_pos_order_line_server_price on public.order_lines;
create trigger trg_pos_order_line_server_price
before insert or update of item_id, name, unit_price, sucursal_id on public.order_lines
for each row execute function public.pos_apply_server_menu_price();

create or replace function public.pos_order_line_create(
  p_token text,
  p_order_id uuid,
  p_item_id uuid,
  p_qty int,
  p_modifiers jsonb default '[]'::jsonb,
  p_client_key text default null
) returns public.order_lines
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_actor record;
  v_order public.orders;
  v_item public.menu_items;
  v_line public.order_lines;
  v_existing public.order_lines;
  v_sucursal uuid;
begin
  select * into v_actor from public.pos_authorize(p_token, 'linea');
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  v_sucursal := v_order.sucursal_id;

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

  insert into public.order_lines(order_id, item_id, name, qty, unit_price, modifiers, sucursal_id, client_key)
  values (v_order.id, v_item.id, v_item.name, p_qty, greatest(0, coalesce(v_item.price, 0)), coalesce(p_modifiers, '[]'::jsonb), v_sucursal, p_client_key)
  on conflict (sucursal_id, client_key) where client_key is not null
  do nothing
  returning * into v_line;
  if not found and p_client_key is not null then
    select * into v_line
      from public.order_lines
     where sucursal_id = v_sucursal and client_key = p_client_key;
  end if;
  return v_line;
end;
$$;

revoke all on function public.pos_order_line_create(text, uuid, uuid, int, jsonb, text) from public, anon, authenticated;
grant execute on function public.pos_order_line_create(text, uuid, uuid, int, jsonb, text) to anon, authenticated;

comment on function public.pos_order_line_create(text, uuid, uuid, int, jsonb, text)
is 'Crea una línea idempotente resolviendo nombre y precio desde menu_items en servidor.';
