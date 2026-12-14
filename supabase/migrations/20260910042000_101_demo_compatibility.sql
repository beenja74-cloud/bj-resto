-- ============================================================================
-- 101 · Configuración del canal de solicitudes demo
--
-- La configuración permite pausar la recepción pública y cambiar el texto o
-- duración por defecto. No aprovisiona tenants ni credenciales.
-- ============================================================================

create table if not exists public.saas_demo_config (
  id           boolean primary key default true check (id),
  activa       boolean not null default true,
  mensaje      text,
  dias         integer not null default 7 check (dias between 1 and 90),
  actualizado  timestamptz not null default now()
);

insert into public.saas_demo_config (id) values (true) on conflict (id) do nothing;

alter table public.saas_demo_config enable row level security;
revoke all on public.saas_demo_config from public, anon, authenticated;
grant all on public.saas_demo_config to service_role;

drop policy if exists "config demo equipo lee" on public.saas_demo_config;
create policy "config demo equipo lee" on public.saas_demo_config
  for select to authenticated using (public.saas_es_admin());

-- Lectura pública mínima: no expone solicitudes ni credenciales.
drop function if exists public.saas_demo_disponible();
create function public.saas_demo_disponible()
returns table (activa boolean, mensaje text, dias integer)
language sql
stable
security definer
set search_path = public
as $$
  select c.activa, c.mensaje, c.dias
    from public.saas_demo_config c
   where c.id;
$$;

revoke all on function public.saas_demo_disponible() from public;
grant execute on function public.saas_demo_disponible() to anon, authenticated;

drop function if exists public.saas_demo_config_set(boolean, text, integer);
create function public.saas_demo_config_set(
  p_activa  boolean,
  p_mensaje text default null,
  p_dias    integer default null
)
returns table (activa boolean, mensaje text, dias integer)
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if not public.saas_es_admin() then
    raise exception 'PERMISO_DENEGADO: sólo el equipo del servicio puede cambiar las demos'
      using errcode = '42501';
  end if;

  update public.saas_demo_config c
     set activa      = coalesce(p_activa, c.activa),
         mensaje     = nullif(btrim(coalesce(p_mensaje, c.mensaje, '')), ''),
         dias        = greatest(1, least(90, coalesce(p_dias, c.dias))),
         actualizado = now()
   where c.id;

  return query
    select c.activa, c.mensaje, c.dias
      from public.saas_demo_config c
     where c.id;
end;
$$;

revoke all on function public.saas_demo_config_set(boolean, text, integer) from public, anon;
grant execute on function public.saas_demo_config_set(boolean, text, integer) to authenticated;

-- La solicitud pendiente se define en 102 y se endurece en 104.
-- ============================================================================
