-- 119 · Integridad cross-tenant para preproducción
-- Impide que funciones SECURITY DEFINER creen o modifiquen objetos cuya
-- sucursal no coincide con las relaciones involucradas.

begin;

create or replace function public.pos_enforce_order_tenant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_table_sucursal uuid;
begin
  if new.table_id is not null then
    select sucursal_id into v_table_sucursal
      from public.restaurant_tables
     where id = new.table_id;
    if v_table_sucursal is null or new.sucursal_id is distinct from v_table_sucursal then
      raise exception 'TENANT_MISMATCH: el pedido y la mesa pertenecen a sucursales distintas'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_pos_enforce_order_tenant on public.orders;
create trigger trg_pos_enforce_order_tenant
before insert or update of table_id, sucursal_id on public.orders
for each row execute function public.pos_enforce_order_tenant();

create or replace function public.pos_enforce_order_line_tenant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_order_sucursal uuid; v_item_sucursal uuid;
begin
  select sucursal_id into v_order_sucursal from public.orders where id = new.order_id;
  if v_order_sucursal is null or new.sucursal_id is distinct from v_order_sucursal then
    raise exception 'TENANT_MISMATCH: la línea y el pedido pertenecen a sucursales distintas'
      using errcode = '42501';
  end if;
  if new.item_id is not null then
    select sucursal_id into v_item_sucursal from public.menu_items where id = new.item_id;
    if v_item_sucursal is null or new.sucursal_id is distinct from v_item_sucursal then
      raise exception 'TENANT_MISMATCH: la línea y el producto pertenecen a sucursales distintas'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_pos_enforce_order_line_tenant on public.order_lines;
create trigger trg_pos_enforce_order_line_tenant
before insert or update of order_id, item_id, sucursal_id on public.order_lines
for each row execute function public.pos_enforce_order_line_tenant();

create or replace function public.pos_enforce_payment_tenant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_order_sucursal uuid; v_table_sucursal uuid; v_session_sucursal uuid;
begin
  if new.order_id is not null then
    select sucursal_id into v_order_sucursal from public.orders where id = new.order_id;
    if v_order_sucursal is null or new.sucursal_id is distinct from v_order_sucursal then
      raise exception 'TENANT_MISMATCH: el pago y el pedido pertenecen a sucursales distintas'
        using errcode = '42501';
    end if;
  end if;
  if new.table_code is not null and new.order_id is not null then
    select t.sucursal_id into v_table_sucursal
      from public.orders o join public.restaurant_tables t on t.id = o.table_id
     where o.id = new.order_id;
    if v_table_sucursal is null or new.sucursal_id is distinct from v_table_sucursal then
      raise exception 'TENANT_MISMATCH: el pago y la mesa pertenecen a sucursales distintas'
        using errcode = '42501';
    end if;
  end if;
  if new.cash_session_id is not null then
    select sucursal_id into v_session_sucursal from public.cash_sessions where id = new.cash_session_id;
    if v_session_sucursal is null or new.sucursal_id is distinct from v_session_sucursal then
      raise exception 'TENANT_MISMATCH: el pago y la caja pertenecen a sucursales distintas'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_pos_enforce_payment_tenant on public.payments;
create trigger trg_pos_enforce_payment_tenant
before insert or update of order_id, cash_session_id, sucursal_id on public.payments
for each row execute function public.pos_enforce_payment_tenant();

-- El autoservicio público siempre opera en el tenant indicado por la URL/header
-- actual; no debe aprovechar relaciones históricas o permisos de administración.
create or replace function public.pos_autoservicio_cobrado(p_table_code text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_rows integer;
begin
  update public.order_lines l
     set cobro_status = 'pagado', cobro_at = now(), hold_until = now()
    from public.orders o
    join public.restaurant_tables m on m.id = o.table_id
   where l.order_id = o.id
     and m.sucursal_id = public.pos_sucursal_actual()
     and upper(m.code) = upper(trim(coalesce(p_table_code, '')))
     and coalesce(l.cobro_status, 'na') = 'por_cobrar'
     and coalesce(l.sent, false) = false;
  get diagnostics v_rows = row_count;
  if v_rows > 0 then perform public.pos_autoservicio_liberar(); end if;
  return v_rows;
end;
$$;

create or replace function public.pos_autoservicio_liberar()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_grupo record; v_total integer := 0;
begin
  for v_grupo in
    select o.id as order_id, m.code as table_code,
           coalesce(mi.station, 'cocina') as station,
           jsonb_agg(jsonb_build_object('name', l.name, 'qty', l.qty,
             'note', nullif((select string_agg(x ->> 'name', ', ') from jsonb_array_elements(coalesce(l.modifiers, '[]'::jsonb)) as x), ''),
             'priority', 'normal', 'seat', l.seat, 'imageUrl', mi.image_url,
             'itemId', l.item_id, 'addedAt', l.created_at, 'sentAt', now()) order by l.created_at) as lines,
           array_agg(l.id) as ids
      from public.order_lines l
      join public.orders o on o.id = l.order_id
      join public.restaurant_tables m on m.id = o.table_id
      left join public.menu_items mi on mi.id = l.item_id
     where m.sucursal_id = public.pos_sucursal_actual()
       and coalesce(l.sent, false) = false
       and l.hold_until is not null and l.hold_until <= now()
       and coalesce(l.approval_status, 'auto') in ('auto', 'aceptado')
       and coalesce(l.cobro_status, 'na') <> 'por_cobrar'
       and o.status = 'abierta'
     group by o.id, m.code, coalesce(mi.station, 'cocina')
  loop
    insert into public.kitchen_tickets(order_id, table_code, station, status, priority, batch_id, lines)
    values (v_grupo.order_id, v_grupo.table_code, v_grupo.station, 'pendiente', 'normal', gen_random_uuid(), v_grupo.lines);
    update public.order_lines set sent = true, sent_at = now(), hold_until = null where id = any(v_grupo.ids);
    v_total := v_total + array_length(v_grupo.ids, 1);
  end loop;
  return v_total;
end;
$$;

revoke execute on function public.pos_autoservicio_cobrado(text) from public;
revoke execute on function public.pos_autoservicio_liberar() from public;
grant execute on function public.pos_autoservicio_cobrado(text) to anon, authenticated;
grant execute on function public.pos_autoservicio_liberar() to anon, authenticated;

commit;
