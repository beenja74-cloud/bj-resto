-- El POS escribe catálogo por RPC con token de turno. Se evita conceder DML
-- directo a anon: la autorización de menú se ejecuta dentro de PostgreSQL.
revoke insert, update, delete on table public.menu_items from anon;
revoke insert, update, delete on table public.menu_categories from anon;

create or replace function public.pos_menu_item_create(
  p_token text, p_sucursal_id uuid, p_name text, p_category_id uuid,
  p_price integer, p_station text default 'cocina', p_modifiers jsonb default '[]'::jsonb
) returns public.menu_items
language plpgsql security definer set search_path = public, extensions as $$
declare v_row public.menu_items;
begin
  perform 1 from public.pos_authorize(p_token, 'menu');
  if p_sucursal_id is null or p_sucursal_id <> public.pos_sucursal_actual() then
    raise exception 'SUCURSAL_INVALIDA' using errcode = '42501';
  end if;
  insert into public.menu_items(name, category_id, price, station, modifiers, sucursal_id, tenant_id)
  select trim(p_name), p_category_id, greatest(coalesce(p_price,0),0), coalesce(nullif(trim(p_station),''),'cocina'), coalesce(p_modifiers,'[]'::jsonb), p_sucursal_id, s.restaurante_id
  from public.saas_sucursales s where s.id = p_sucursal_id
  returning * into v_row;
  if v_row.id is null then raise exception 'SUCURSAL_NO_ENCONTRADA'; end if;
  return v_row;
end; $$;

create or replace function public.pos_menu_item_update(
  p_token text, p_id uuid, p_sucursal_id uuid, p_patch jsonb
) returns public.menu_items
language plpgsql security definer set search_path = public, extensions as $$
declare v_row public.menu_items;
begin
  perform 1 from public.pos_authorize(p_token, 'menu');
  if p_sucursal_id is null or p_sucursal_id <> public.pos_sucursal_actual() then
    raise exception 'SUCURSAL_INVALIDA' using errcode = '42501';
  end if;
  update public.menu_items set
    name = case when p_patch ? 'name' then trim(p_patch->>'name') else name end,
    category_id = case when p_patch ? 'category_id' then nullif(p_patch->>'category_id','')::uuid else category_id end,
    price = case when p_patch ? 'price' then greatest((p_patch->>'price')::integer,0) else price end,
    station = case when p_patch ? 'station' then coalesce(nullif(trim(p_patch->>'station'),''),'cocina') else station end,
    available = case when p_patch ? 'available' then (p_patch->>'available')::boolean else available end,
    modifiers = case when p_patch ? 'modifiers' then coalesce(p_patch->'modifiers','[]'::jsonb) else modifiers end,
    image_url = case when p_patch ? 'image_url' then nullif(p_patch->>'image_url','') else image_url end,
    description = case when p_patch ? 'description' then nullif(p_patch->>'description','') else description end,
    details = case when p_patch ? 'details' then nullif(p_patch->>'details','') else details end,
    variants = case when p_patch ? 'variants' then coalesce(p_patch->'variants','[]'::jsonb) else variants end,
    badge = case when p_patch ? 'badge' then nullif(p_patch->>'badge','') else badge end,
    updated_at = now()
  where id = p_id and sucursal_id = p_sucursal_id
  returning * into v_row;
  if v_row.id is null then raise exception 'PRODUCTO_NO_ENCONTRADO' using errcode = '22023'; end if;
  return v_row;
end; $$;

create or replace function public.pos_menu_item_delete(p_token text, p_id uuid, p_sucursal_id uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform 1 from public.pos_authorize(p_token, 'menu');
  if p_sucursal_id is null or p_sucursal_id <> public.pos_sucursal_actual() then
    raise exception 'SUCURSAL_INVALIDA' using errcode = '42501';
  end if;
  delete from public.menu_items where id = p_id and sucursal_id = p_sucursal_id;
  if not found then raise exception 'PRODUCTO_NO_ENCONTRADO' using errcode = '22023'; end if;
end; $$;

revoke all on function public.pos_menu_item_create(text,uuid,text,uuid,integer,text,jsonb) from public;
revoke all on function public.pos_menu_item_update(text,uuid,uuid,jsonb) from public;
revoke all on function public.pos_menu_item_delete(text,uuid,uuid) from public;
grant execute on function public.pos_menu_item_create(text,uuid,text,uuid,integer,text,jsonb) to anon, authenticated, service_role;
grant execute on function public.pos_menu_item_update(text,uuid,uuid,jsonb) to anon, authenticated, service_role;
grant execute on function public.pos_menu_item_delete(text,uuid,uuid) to anon, authenticated, service_role;
