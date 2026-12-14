-- Corrige una fuga semántica multi-tenant: las RPC no deben leer siempre
-- carta_theme.id=1. Cada sucursal usa su propia configuración; la fila global
-- queda sólo como fallback para instalaciones antiguas sin configuración local.
begin;

create or replace function public.pos_carta_theme_actual()
returns public.carta_theme
language sql stable security definer
set search_path = public
as $$
  select t.*
    from public.carta_theme t
   where t.sucursal_id = public.pos_sucursal_actual()
      or (t.sucursal_id is null and not exists (
            select 1 from public.carta_theme x
             where x.sucursal_id = public.pos_sucursal_actual()
          ))
   order by (t.sucursal_id is null), t.id
   limit 1
$$;

create or replace function public.pos_autoservicio_activo()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select selfservice_enabled from public.pos_carta_theme_actual()), false) $$;

create or replace function public.pos_autoservicio_config()
returns table(enabled boolean, minutes integer, title text, note text, approval text, all_tables boolean, button boolean, sign text)
language sql stable security definer set search_path = public
as $$
  select coalesce(t.selfservice_enabled, false),
         greatest(0, least(60, coalesce(t.selfservice_minutes, 5))),
         coalesce(t.selfservice_title, ''), coalesce(t.selfservice_note, ''),
         coalesce(t.selfservice_approval, 'auto'), coalesce(t.selfservice_all_tables, false),
         coalesce(t.selfservice_button, true), coalesce(t.selfservice_sign, '')
    from public.pos_carta_theme_actual() t
$$;

create or replace function public.pos_autoservicio_mesas()
returns table(id uuid, code text, section_name text, status text, tag text, libre boolean)
language sql stable security definer set search_path = public
as $$
  select m.id, m.code, coalesce(s.name, ''), coalesce(m.status, 'libre'),
         coalesce(nullif(trim(m.selfservice_tag), ''), 'Mesa ' || m.code),
         coalesce(m.status, 'libre') = 'libre'
    from public.restaurant_tables m
    left join public.sections s on s.id = m.section_id
   where public.pos_autoservicio_activo()
     and (coalesce((select all_tables from public.pos_autoservicio_config()), false)
          or coalesce(m.selfservice, true))
     and m.sucursal_id = public.pos_sucursal_actual()
   order by coalesce(s.sort, 0), m.code
$$;

create or replace function public.pos_autoservicio_pedir(
  p_table_code text, p_customer_key text, p_items jsonb
)
returns table(order_id uuid, hold_until timestamptz, lineas integer, approval text)
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_theme public.carta_theme;
  v_table public.restaurant_tables%rowtype;
  v_order_id uuid;
  v_hold timestamptz;
  v_status text;
  v_item record;
  v_menu record;
  v_count integer := 0;
begin
  select * into v_theme from public.pos_carta_theme_actual();
  if not coalesce(v_theme.selfservice_enabled, false) then raise exception 'El autoservicio está desactivado'; end if;
  if coalesce(trim(p_customer_key), '') = '' then raise exception 'Falta identificar el teléfono del comensal'; end if;
  select * into v_table from public.restaurant_tables where upper(code)=upper(trim(p_table_code)) and sucursal_id=public.pos_sucursal_actual() limit 1;
  if not found then raise exception 'Esa mesa no existe'; end if;
  if not coalesce(v_table.selfservice, true) and not coalesce(v_theme.selfservice_all_tables, false) then raise exception 'Esta mesa la atiende un garzón'; end if;
  v_hold := now() + make_interval(mins => greatest(0, least(60, coalesce(v_theme.selfservice_minutes, 5))));
  v_status := case when coalesce(v_theme.selfservice_approval, 'auto')='aprobacion' then 'pendiente' else 'auto' end;
  select id into v_order_id from public.orders where table_id=v_table.id and status='abierta' order by created_at limit 1;
  if v_order_id is null then
    insert into public.orders(table_id,ticket,status,waiter_name,sucursal_id)
    values(v_table.id,'#'||lpad(((extract(epoch from now())::bigint)%100000)::text,5,'0'),'abierta','Autoservicio',v_table.sucursal_id)
    returning id into v_order_id;
  end if;
  for v_item in select * from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) as e(value) loop
    select mi.id,mi.name,mi.price,coalesce(mi.available,true) available into v_menu
      from public.menu_items mi where mi.id=(v_item.value->>'item_id')::uuid and mi.sucursal_id=v_table.sucursal_id;
    continue when not found or not v_menu.available;
    insert into public.order_lines(order_id,item_id,name,qty,unit_price,modifiers,sent,hold_until,customer_key,source,approval_status)
    values(v_order_id,v_menu.id,v_menu.name,greatest(1,least(30,coalesce((v_item.value->>'qty')::int,1))),v_menu.price,'[]'::jsonb,false,v_hold,trim(p_customer_key),'cliente',v_status);
    v_count := v_count + 1;
  end loop;
  if v_count=0 then raise exception 'No hay productos disponibles en el pedido'; end if;
  update public.restaurant_tables set status='ocupada', opened_at=coalesce(opened_at,now()), guests=greatest(coalesce(guests,0),1) where id=v_table.id and coalesce(status,'libre')='libre';
  return query select v_order_id,v_hold,v_count,coalesce(v_theme.selfservice_approval,'auto');
end;
$$;

create or replace function public.pos_autoservicio_pedir(
  p_table_code text, p_customer_key text, p_items jsonb, p_customer_name text, p_customer_phone text default ''
)
returns table(order_id uuid, hold_until timestamptz, lineas integer, approval text)
language plpgsql security definer set search_path = public, extensions
as $$
declare v_name text:=nullif(left(trim(coalesce(p_customer_name,'')),40),''); v_row record;
begin
  if v_name is null or length(v_name)<2 then raise exception 'Falta el nombre del comensal'; end if;
  for v_row in select * from public.pos_autoservicio_pedir(p_table_code,p_customer_key,p_items) loop
    update public.order_lines ol set customer_name=v_name,customer_phone=nullif(left(trim(coalesce(p_customer_phone,'')),20),'')
     where ol.order_id=v_row.order_id and ol.customer_key=p_customer_key and coalesce(ol.sent,false)=false;
    order_id:=v_row.order_id; hold_until:=v_row.hold_until; lineas:=v_row.lineas; approval:=v_row.approval; return next;
  end loop;
end;
$$;

create or replace function public.pos_autoservicio_responder(
  p_line_ids uuid[], p_accept boolean, p_by text, p_role text, p_reason text default ''
)
returns integer language plpgsql security definer set search_path = public, extensions
as $$
declare v_role text:=lower(coalesce(nullif(trim(p_role),''),'cocina')); v_pay_first boolean; v_line record; v_count integer:=0;
begin
  if v_role not in ('admin','cocina','garzon','cajero') then raise exception 'Rol no autorizado para responder pedidos'; end if;
  select coalesce(selfservice_pay_first,true) into v_pay_first from public.pos_carta_theme_actual();
  for v_line in select l.id,l.order_id,l.name,l.qty,l.customer_key,coalesce(l.decided_role,'') rol_previo,m.code table_code
    from public.order_lines l join public.orders o on o.id=l.order_id join public.restaurant_tables m on m.id=o.table_id
   where l.id=any(coalesce(p_line_ids,'{}'::uuid[])) and m.sucursal_id=public.pos_sucursal_actual() and coalesce(l.sent,false)=false loop
    if v_role<>'admin' and v_line.rol_previo='admin' then continue; end if;
    update public.order_lines set approval_status=case when p_accept then 'aceptado' else 'rechazado' end, decided_by=nullif(trim(coalesce(p_by,'')),''), decided_role=v_role, decided_at=now(), reject_reason=case when p_accept then null else nullif(trim(coalesce(p_reason,'')),'') end, cobro_status=case when p_accept and coalesce(v_pay_first,true) and coalesce(cobro_status,'na')<>'pagado' then 'por_cobrar' when not p_accept then 'na' else coalesce(cobro_status,'na') end, hold_until=case when not p_accept then null when coalesce(v_pay_first,true) then null else now() end where id=v_line.id;
    insert into public.autoservicio_decisiones(line_id,order_id,table_code,customer_key,item_name,qty,decision,decided_by,decided_role,reason) values(v_line.id,v_line.order_id,v_line.table_code,v_line.customer_key,v_line.name,v_line.qty,case when p_accept then 'aceptado' else 'rechazado' end,nullif(trim(coalesce(p_by,'')),''),v_role,case when p_accept then null else nullif(trim(coalesce(p_reason,'')),'') end);
    v_count:=v_count+1;
  end loop;
  if p_accept and not coalesce(v_pay_first,true) then perform public.pos_autoservicio_liberar(); end if;
  return v_count;
end;
$$;

comment on function public.pos_carta_theme_actual() is 'Resuelve configuración de carta/autoservicio por sucursal activa; fallback global sólo si no existe fila tenant.';

commit;
