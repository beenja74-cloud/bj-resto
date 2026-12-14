/*
# 98 · Logo del servicio, letras por sección y letras por restaurante

Completa lo que dejó el 97:

  · `saas_estilo.logo_url`: el logo del servicio, que se ve en la barra del
    equipo y en la portada de la carta.
  · `saas_estilo.fuente_*_panel|portada|carta`: tipografías propias de cada
    zona del sistema (vacío = usa las generales del 97).
  · `saas_sucursales.fuente_titulos|fuente_texto`: la tipografía propia de
    cada restaurante, que manda en su carta pública.

Lectura: pública (la carta la abre cualquiera).
Escritura: sólo el equipo dueño (`saas_es_admin()`).

Requiere: 96 y 97. Es idempotente: se puede correr las veces que haga falta.
*/

/* ── 1 · Estilo del servicio: logo y letras por sección ─────────────────── */

alter table public.saas_estilo
  add column if not exists logo_url text,
  add column if not exists fuente_titulos_panel text,
  add column if not exists fuente_texto_panel text,
  add column if not exists fuente_titulos_portada text,
  add column if not exists fuente_texto_portada text,
  add column if not exists fuente_titulos_carta text,
  add column if not exists fuente_texto_carta text;

-- Lista única de tipografías permitidas (las mismas que ofrece el panel).
create or replace function public.saas_fuente_valida(p_valor text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_valor is null or p_valor = '' or p_valor in (
    'space-grotesk','outfit','inter','dm-sans','manrope','poppins',
    'montserrat','nunito','playfair','lora','bebas','oswald'
  );
$$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'saas_estilo_fuentes_seccion'
      and conrelid = 'public.saas_estilo'::regclass
  ) then
    alter table public.saas_estilo
      add constraint saas_estilo_fuentes_seccion check (
        public.saas_fuente_valida(fuente_titulos_panel)
        and public.saas_fuente_valida(fuente_texto_panel)
        and public.saas_fuente_valida(fuente_titulos_portada)
        and public.saas_fuente_valida(fuente_texto_portada)
        and public.saas_fuente_valida(fuente_titulos_carta)
        and public.saas_fuente_valida(fuente_texto_carta)
      );
  end if;
end $$;

/* ── 2 · Letras propias de cada restaurante ─────────────────────────────── */

alter table public.saas_sucursales
  add column if not exists fuente_titulos text,
  add column if not exists fuente_texto text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'saas_sucursales_fuentes'
      and conrelid = 'public.saas_sucursales'::regclass
  ) then
    alter table public.saas_sucursales
      add constraint saas_sucursales_fuentes check (
        public.saas_fuente_valida(fuente_titulos)
        and public.saas_fuente_valida(fuente_texto)
      );
  end if;
end $$;

/*
 Las letras de un local NO se guardan con un UPDATE directo: el blindaje de
 seguridad (fase 1) sólo deja tocar nombre, logo, color, dirección y comuna.
 Se guardan por esta función, que exige ser del equipo dueño.
*/
create or replace function public.saas_sucursal_fuentes(
  p_sucursal uuid,
  p_titulos text,
  p_texto text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.saas_es_admin() then
    raise exception 'SIN_PERMISO';
  end if;
  if not (public.saas_fuente_valida(p_titulos) and public.saas_fuente_valida(p_texto)) then
    raise exception 'FUENTE_NO_VALIDA';
  end if;
  update public.saas_sucursales
     set fuente_titulos = nullif(p_titulos, ''),
         fuente_texto = nullif(p_texto, '')
   where id = p_sucursal;
end $$;

revoke all on function public.saas_sucursal_fuentes(uuid, text, text) from public, anon;
grant execute on function public.saas_sucursal_fuentes(uuid, text, text) to authenticated;

/* ── 3 · La carta pública necesita saber las letras del local ───────────── */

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
  fuente_texto text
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
         exists (select 1 from public.saas_dias d
                  where d.sucursal_id = su.id and d.fecha = current_date),
         su.logo_url,
         su.color,
         su.direccion,
         su.comuna,
         su.portada_visible,
         su.portada_orden,
         su.fuente_titulos,
         su.fuente_texto
    from public.saas_sucursales su
    join public.saas_restaurantes r on r.id = su.restaurante_id
   order by su.portada_orden, r.nombre, su.nombre;
$$;

revoke all on function public.saas_sucursales_publicas() from public;
grant execute on function public.saas_sucursales_publicas() to anon, authenticated;

/* ── 4 · El panel del equipo también las muestra ────────────────────────── */

create or replace function public.saas_panel_json()
returns setof jsonb
language sql
security definer
set search_path = public
as $$
  select to_jsonb(p)
         || jsonb_build_object(
              'archivada', coalesce(s.archivada, false),
              'restaurante_archivado', coalesce(r.archivada, false),
              'fuente_titulos', s.fuente_titulos,
              'fuente_texto', s.fuente_texto
            )
    from saas_panel p
    join saas_sucursales s on s.id = p.id
    left join saas_restaurantes r on r.id = s.restaurante_id
   where saas_es_admin()
   order by p.restaurante, p.nombre
$$;

revoke all on function public.saas_panel_json() from public, anon;
grant execute on function public.saas_panel_json() to authenticated;

-- ============================================================================
-- Después de correr esto: en /equipo → «Colores y letras» sube el logo y elige
-- la tipografía de cada zona; en «Restaurantes» → «Detalles» elige la
-- tipografía propia de la carta de cada local.
-- ============================================================================
