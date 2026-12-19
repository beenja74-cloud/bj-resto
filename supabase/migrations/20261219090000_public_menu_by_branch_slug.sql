-- La carta pública debe poder resolver el local por slug aun cuando el gateway
-- no propague x-pos-sucursal al setting request.headers de PostgREST.
create or replace function public.pos_carta_publica(p_sucursal_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select jsonb_build_object(
    'categories', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', c.id, 'name', c.name, 'sort', c.sort)
        order by c.sort, c.name
      )
      from public.menu_categories c
      join public.saas_sucursales s on s.id = c.sucursal_id
      where s.slug = lower(trim(p_sucursal_slug))
        and s.activa = true
        and exists (
          select 1
          from public.menu_items i
          where i.category_id = c.id
            and i.sucursal_id = c.sucursal_id
            and i.available = true
        )
    ), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'name', i.name,
          'category_id', i.category_id,
          'price', i.price,
          'available', i.available,
          'image_url', i.image_url,
          'description', i.description,
          'details', i.details,
          'variants', i.variants,
          'badge', i.badge,
          'station', i.station
        )
        order by i.name
      )
      from public.menu_items i
      join public.saas_sucursales s on s.id = i.sucursal_id
      where s.slug = lower(trim(p_sucursal_slug))
        and s.activa = true
        and i.available = true
    ), '[]'::jsonb)
  );
$function$;

revoke all on function public.pos_carta_publica(text) from public;
grant execute on function public.pos_carta_publica(text) to anon, authenticated;
