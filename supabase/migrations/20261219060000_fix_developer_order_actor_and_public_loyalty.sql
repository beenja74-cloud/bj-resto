-- El desarrollador usa Supabase Auth, no una sesión POS con PIN.
-- Las RPC de pedidos deben reconocer esa identidad antes de leer v_actor.
create or replace function public.pos_open_order(
  p_token text,
  p_table_id uuid,
  p_order_id uuid default null,
  p_ticket text default null
)
returns public.orders
language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_actor record;
  v_order public.orders;
  v_ticket text;
  v_sucursal uuid;
  v_table_sucursal uuid;
  v_admin_auth boolean := public.pos_es_admin_autenticado();
begin
  select t.sucursal_id into v_table_sucursal from public.restaurant_tables t where t.id = p_table_id;
  if p_table_id is null or v_table_sucursal is null then raise exception 'Falta la mesa'; end if;

  if v_admin_auth then
    v_sucursal := public.pos_actor_sucursal();
  else
    select * into v_actor from public.pos_authorize(p_token, 'linea');
    if not found or v_actor.staff_id is null then
      raise exception 'SESION_INVALIDA: vuelve a ingresar con tu PIN' using errcode = '28000';
    end if;
    select s.sucursal_id into v_sucursal from public.staff s where s.id = v_actor.staff_id;
  end if;

  if v_sucursal is null or v_sucursal is distinct from v_table_sucursal then
    raise exception 'La mesa pertenece a otro local' using errcode = '42501';
  end if;

  select * into v_order from public.orders
   where table_id = p_table_id and status = 'abierta'
   order by created_at asc, id asc limit 1;
  if found then return v_order; end if;

  v_ticket := coalesce(nullif(btrim(coalesce(p_ticket, '')), ''), '#' || lpad(((extract(epoch from now())::bigint) % 100000)::text, 5, '0'));
  begin
    insert into public.orders (id, table_id, ticket, status, waiter_id, waiter_name, sucursal_id)
    values (coalesce(p_order_id, gen_random_uuid()), p_table_id, v_ticket, 'abierta',
      case when v_admin_auth then null else v_actor.staff_id end,
      case when v_admin_auth then 'Desarrollador' else v_actor.name end, v_sucursal)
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

grant execute on function public.pos_open_order(text, uuid, uuid, text) to anon, authenticated, service_role;

create or replace function public.pos_order_line_create(
  p_token text, p_order_id uuid, p_item_id uuid, p_qty integer,
  p_modifiers jsonb default '[]'::jsonb, p_seat integer default null, p_client_key text default null
)
returns public.order_lines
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
  v_admin_auth boolean := public.pos_es_admin_autenticado();
begin
  if v_admin_auth then
    v_sucursal := public.pos_actor_sucursal();
  else
    select * into v_actor from public.pos_authorize(p_token, 'linea');
    if not found or v_actor.staff_id is null then
      raise exception 'SESION_INVALIDA: vuelve a ingresar con tu PIN' using errcode = '28000';
    end if;
    select s.sucursal_id into v_sucursal from public.staff s where s.id = v_actor.staff_id;
  end if;
  if v_sucursal is null then raise exception 'Sucursal operativa no resuelta' using errcode = '42501'; end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if v_order.sucursal_id is distinct from v_sucursal then raise exception 'El pedido pertenece a otro local' using errcode = '42501'; end if;
  if p_client_key is not null then
    select * into v_existing from public.order_lines where sucursal_id = v_sucursal and client_key = p_client_key;
    if found then return v_existing; end if;
  end if;
  select * into v_item from public.menu_items
   where id = p_item_id and (sucursal_id = v_sucursal or sucursal_id is null) and available = true;
  if not found then raise exception 'Producto no disponible'; end if;
  if coalesce(p_qty, 0) <= 0 then raise exception 'Cantidad inválida'; end if;
  insert into public.order_lines(order_id, item_id, name, qty, unit_price, modifiers, seat, sucursal_id, client_key)
  values (v_order.id, v_item.id, v_item.name, p_qty, greatest(0, coalesce(v_item.price, 0)),
    coalesce(p_modifiers, '[]'::jsonb), p_seat, v_sucursal, p_client_key)
  on conflict (sucursal_id, client_key) where client_key is not null do nothing
  returning * into v_line;
  if not found and p_client_key is not null then
    select * into v_line from public.order_lines where sucursal_id = v_sucursal and client_key = p_client_key;
  end if;
  return v_line;
end;
$$;

grant execute on function public.pos_order_line_create(text, uuid, uuid, integer, jsonb, integer, text) to anon, authenticated, service_role;

-- Registro público del club de clientes: no expone filas ni datos personales.
alter table public.pos_clientes
  add column if not exists ecosistema_tokens integer not null default 0 check (ecosistema_tokens >= 0),
  add column if not exists consentimiento_newsletter boolean not null default false,
  add column if not exists consentimiento_eventos boolean not null default false;

create or replace function public.pos_cliente_registro_publico(
  p_slug text, p_nombre text, p_telefono text, p_email text default '',
  p_newsletter boolean default false, p_eventos boolean default false
)
returns table(tokens integer, nombre text)
language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_sucursal uuid;
  v_tenant uuid;
  v_tel text := regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g');
  v_nombre text := left(trim(coalesce(p_nombre, '')), 80);
  v_email text := lower(left(trim(coalesce(p_email, '')), 120));
  v_cliente public.pos_clientes;
begin
  select s.id, s.restaurante_id into v_sucursal, v_tenant
    from public.saas_sucursales s where lower(s.slug) = lower(trim(p_slug)) and s.activa limit 1;
  if v_sucursal is null then raise exception 'Local no disponible'; end if;
  if length(v_tel) < 8 or length(v_tel) > 15 then raise exception 'Escribe un teléfono válido'; end if;
  if v_nombre = '' then raise exception 'Escribe tu nombre'; end if;
  if v_email <> '' and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Escribe un correo válido'; end if;

  select * into v_cliente from public.pos_clientes where sucursal_id = v_sucursal and telefono = v_tel for update;
  if found then
    update public.pos_clientes set nombre=v_nombre, email=case when v_email='' then email else v_email end,
      consentimiento_newsletter=consentimiento_newsletter or coalesce(p_newsletter,false),
      consentimiento_eventos=consentimiento_eventos or coalesce(p_eventos,false), actualizado_en=now()
      where id=v_cliente.id returning * into v_cliente;
    tokens := v_cliente.ecosistema_tokens; nombre := v_cliente.nombre; return next; return;
  end if;

  insert into public.pos_clientes(
    telefono,nombre,email,consentimiento_fidelidad,consentimiento_concurso,
    consentimiento_newsletter,consentimiento_eventos,consentimiento_version,consentimiento_fecha,
    actualizado_en,sucursal_id,tenant_id,ecosistema_tokens
  ) values (
    v_tel,v_nombre,v_email,true,false,coalesce(p_newsletter,false),coalesce(p_eventos,false),
    'ecosistema-v1',now(),now(),v_sucursal,v_tenant,100
  ) returning * into v_cliente;
  tokens := v_cliente.ecosistema_tokens; nombre := v_cliente.nombre; return next;
exception when unique_violation then
  select * into v_cliente from public.pos_clientes where sucursal_id=v_sucursal and telefono=v_tel;
  tokens := v_cliente.ecosistema_tokens; nombre := v_cliente.nombre; return next;
end;
$$;

revoke all on function public.pos_cliente_registro_publico(text,text,text,text,boolean,boolean) from public;
grant execute on function public.pos_cliente_registro_publico(text,text,text,text,boolean,boolean) to anon, authenticated;
