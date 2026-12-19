begin;

-- El feed público incluye sólo locales activos y vigentes. Las cartas ocultas
-- por portada_visible conservan el acceso directo por QR; sólo se excluyen
-- bajas, restaurantes archivados y registros identificados como pruebas.
drop function if exists public.saas_sucursales_publicas();

create function public.saas_sucursales_publicas()
returns table (
  slug text,
  nombre text,
  restaurante text,
  restaurante_id uuid,
  activa boolean,
  dia_pagado boolean,
  logo_url text,
  color text,
  direccion text,
  comuna text,
  portada_visible boolean,
  portada_orden integer,
  fuente_titulos text,
  fuente_texto text,
  landing_titulo text,
  landing_bajada text,
  landing_insignia text,
  landing_tarjeta_titulo text,
  landing_tarjeta_bajada text,
  landing_fondo_url text,
  landing_fondo_color text,
  landing_mostrar_otros boolean,
  archivada boolean,
  restaurante_archivado boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select su.slug,
         su.nombre,
         r.nombre,
         r.id,
         su.activa,
         exists (
           select 1
             from public.saas_dias d
            where d.sucursal_id = su.id
              and d.fecha = current_date
         ),
         su.logo_url,
         su.color,
         su.direccion,
         su.comuna,
         su.portada_visible,
         su.portada_orden,
         su.fuente_titulos,
         su.fuente_texto,
         su.landing_titulo,
         su.landing_bajada,
         su.landing_insignia,
         su.landing_tarjeta_titulo,
         su.landing_tarjeta_bajada,
         su.landing_fondo_url,
         su.landing_fondo_color,
         su.landing_mostrar_otros,
         coalesce(su.archivada, false),
         coalesce(r.archivada, false)
    from public.saas_sucursales su
    join public.saas_restaurantes r on r.id = su.restaurante_id
   where coalesce(su.activa, false)
     and not coalesce(su.archivada, false)
     and not coalesce(r.archivada, false)
     and concat_ws(' ', su.slug, su.nombre, r.nombre) !~*
         '(^|[^[:alnum:]])(test|testing|demo|prueba|ejemplo|deprecated|deprecado|obsoleto|obsolete)([^[:alnum:]]|$)'
   order by su.portada_orden, r.nombre, su.nombre;
$$;

revoke all on function public.saas_sucursales_publicas() from public;
grant execute on function public.saas_sucursales_publicas() to anon, authenticated;

commit;
