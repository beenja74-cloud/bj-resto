-- Los restaurantes operan en Chile. Supabase usa UTC por defecto y
-- current_date cambia a medianoche UTC (21:00/22:00 en Chile), apagando
-- visualmente una sucursal antes de que termine el día local.

create or replace function public.saas_agregar_dias(
  p_sucursal uuid,
  p_dias integer default 1,
  p_origen text default 'pago',
  p_monto integer default 0,
  p_nota text default null
)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_base date;
  v_i integer;
  v_n integer := 0;
  v_hoy date := (now() at time zone 'America/Santiago')::date;
  v_dias integer := greatest(1, least(coalesce(p_dias, 1), 3650));
begin
  perform public.saas_exige_dueno();
  select greatest(coalesce(max(d.fecha), v_hoy - 1), v_hoy - 1)
    into v_base
    from public.saas_dias d
   where d.sucursal_id = p_sucursal;

  for v_i in 1..v_dias loop
    insert into public.saas_dias(sucursal_id, fecha, origen, monto, nota)
    values (p_sucursal, v_base + v_i, coalesce(p_origen, 'pago'), coalesce(p_monto, 0), p_nota)
    on conflict (sucursal_id, fecha) do nothing;
    v_n := v_n + 1;
  end loop;

  update public.saas_sucursales
     set activa = true
   where id = p_sucursal and not coalesce(archivada, false);

  if p_origen = 'regalo' then
    insert into public.saas_alertas(sucursal_id, titulo, mensaje, tipo)
    values (
      p_sucursal,
      '¡Te regalamos ' || v_dias || ' día(s) gratis!',
      coalesce(p_nota, 'Disfrútalo, tu sistema sigue encendido sin costo.'),
      'regalo'
    );
  end if;
  return v_n;
end;
$$;

create or replace function public.saas_activar_hoy(
  p_sucursal uuid,
  p_origen text default 'pago',
  p_monto integer default null
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_monto integer;
  v_hoy date := (now() at time zone 'America/Santiago')::date;
begin
  perform public.saas_exige_dueno();
  select coalesce(p_monto, case when p_origen = 'regalo' then 0 else precio_dia end)
    into v_monto
    from public.saas_sucursales
   where id = p_sucursal;
  update public.saas_sucursales set activa = true where id = p_sucursal;
  insert into public.saas_dias (sucursal_id, fecha, origen, monto)
  values (p_sucursal, v_hoy, coalesce(p_origen, 'pago'), coalesce(v_monto, 0))
  on conflict (sucursal_id, fecha) do nothing;
end;
$$;

create or replace function public.saas_estado(p_slug text default null)
returns table(
  sucursal_id uuid, nombre text, activa boolean, dia_pagado boolean,
  origen_dia text, hasta date, archivada boolean,
  restaurante_archivada boolean, ultimo_dia date
)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $$
  with s as (
    select su.id, su.nombre, su.activa,
           coalesce(su.archivada, false) as archivada,
           coalesce(sr.archivada, false) as restaurante_archivada
      from public.saas_sucursales su
      join public.saas_restaurantes sr on sr.id = su.restaurante_id
     where ((p_slug is not null and su.slug = p_slug)
         or (p_slug is null and su.id = (select c.sucursal_id from public.saas_config c where c.id)))
     limit 1
  ), cobertura as (
    select d.sucursal_id,
           max(d.fecha) filter (where d.fecha >= (now() at time zone 'America/Santiago')::date) as ultimo_dia
      from public.saas_dias d
     group by d.sucursal_id
  )
  select s.id, s.nombre, s.activa,
         exists (
           select 1 from public.saas_dias d
            where d.sucursal_id = s.id
              and d.fecha = (now() at time zone 'America/Santiago')::date
         ),
         (select d.origen from public.saas_dias d
            where d.sucursal_id = s.id
              and d.fecha = (now() at time zone 'America/Santiago')::date
            order by d.creado desc limit 1),
         c.ultimo_dia, s.archivada, s.restaurante_archivada, c.ultimo_dia
    from s left join cobertura c on c.sucursal_id = s.id;
$$;

create or replace view public.saas_panel as
select
  su.id, su.nombre, su.slug, su.activa, su.precio_dia, su.logo_url, su.color,
  su.direccion, su.comuna, su.plan, su.vistas_plan,
  r.id as restaurante_id, r.nombre as restaurante,
  exists (
    select 1 from public.saas_dias d
     where d.sucursal_id = su.id
       and d.fecha = (now() at time zone 'America/Santiago')::date
  ) as dia_pagado,
  (select max(d.fecha) from public.saas_dias d where d.sucursal_id = su.id) as ultimo_dia,
  greatest(
    0,
    coalesce(
      (select max(d.fecha) from public.saas_dias d where d.sucursal_id = su.id)
      - (now() at time zone 'America/Santiago')::date + 1,
      0
    )
  ) as dias_restantes,
  (select count(*) from public.saas_dias d where d.sucursal_id = su.id and d.origen = 'regalo') as dias_regalados,
  (select coalesce(sum(d.monto), 0::bigint) from public.saas_dias d where d.sucursal_id = su.id) as total_cobrado
from public.saas_sucursales su
join public.saas_restaurantes r on r.id = su.restaurante_id
where public.saas_ve_sucursal(su.id);

create or replace function public.saas_sucursales_publicas()
returns table(
  slug text, nombre text, restaurante text, restaurante_id uuid, activa boolean,
  archivada boolean, restaurante_archivado boolean, dia_pagado boolean,
  logo_url text, color text, direccion text, comuna text, portada_visible boolean,
  portada_orden integer, fuente_titulos text, fuente_texto text, landing_titulo text,
  landing_bajada text, landing_insignia text, landing_tarjeta_titulo text,
  landing_tarjeta_bajada text, landing_fondo_url text, landing_fondo_color text,
  landing_mostrar_otros boolean
)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $$
select su.slug, su.nombre, r.nombre, r.id, coalesce(su.activa, false),
       coalesce(su.archivada, false), coalesce(r.archivada, false),
       exists (
         select 1 from public.saas_dias d
          where d.sucursal_id = su.id
            and d.fecha = (now() at time zone 'America/Santiago')::date
       ),
       su.logo_url, su.color, su.direccion, su.comuna, su.portada_visible,
       su.portada_orden, su.fuente_titulos, su.fuente_texto, su.landing_titulo,
       su.landing_bajada, su.landing_insignia, su.landing_tarjeta_titulo,
       su.landing_tarjeta_bajada, su.landing_fondo_url, su.landing_fondo_color,
       su.landing_mostrar_otros
  from public.saas_sucursales su
  join public.saas_restaurantes r on r.id = su.restaurante_id
 where coalesce(su.activa, false)
   and not coalesce(su.archivada, false)
   and not coalesce(r.archivada, false)
   and concat_ws(' ', su.slug, su.nombre, r.nombre) !~* '(^|[^[:alnum:]])(test|testing|demo|prueba|ejemplo|deprecated|deprecado|obsoleto|obsolete)([^[:alnum:]]|$)'
 order by su.portada_orden, r.nombre, su.nombre;
$$;
