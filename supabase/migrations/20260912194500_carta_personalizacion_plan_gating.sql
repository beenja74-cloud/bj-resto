-- Personalización avanzada de carta por sucursal.
-- La configuración es un addon del servicio: si la sucursal no está activa,
-- archivada o con el día vigente, la carta pública ignora esta configuración y
-- usa DEFAULT_CARTA_THEME en el frontend.

create table if not exists public.carta_customizaciones (
  sucursal_id uuid primary key references public.saas_sucursales(id) on delete cascade,
  tenant_id uuid not null,
  enabled boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  updated_by uuid null references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint carta_customizaciones_tenant_fk
    foreign key (sucursal_id, tenant_id)
    references public.saas_sucursales(id, restaurante_id)
    on update cascade on delete cascade,
  constraint carta_customizaciones_config_object_ck
    check (jsonb_typeof(config) = 'object'),
  constraint carta_customizaciones_config_size_ck
    check (length(config::text) <= 50000)
);

create index if not exists carta_customizaciones_tenant_idx
  on public.carta_customizaciones (tenant_id);

alter table public.carta_customizaciones enable row level security;
alter table public.carta_customizaciones force row level security;

revoke all on table public.carta_customizaciones from public, anon, authenticated;
grant all on table public.carta_customizaciones to service_role;

-- La tabla nunca se expone directamente. El acceso público pasa por la RPC
-- allowlist y el acceso DevTeam por las RPC administrativas.
drop policy if exists carta_customizaciones_service_only on public.carta_customizaciones;
create policy carta_customizaciones_service_only
  on public.carta_customizaciones for all to service_role
  using (true) with check (true);

create or replace function public.carta_personalizacion_publica(p_sucursal uuid default public.pos_sucursal_actual())
returns jsonb
language sql stable security definer set search_path = public
as $$
  select case
    when s.activa
      and not coalesce(s.archivada, false)
      and coalesce(p.dia_pagado, false)
      and coalesce(c.enabled, false)
    then c.config
    else null::jsonb
  end
  from public.saas_sucursales s
  left join public.saas_panel p on p.id = s.id
  left join public.carta_customizaciones c on c.sucursal_id = s.id
  where s.id = p_sucursal;
$$;

comment on function public.carta_personalizacion_publica(uuid) is
  'Allowlist pública: devuelve personalización sólo para sucursal activa, no archivada y con día vigente; en otro caso devuelve NULL para usar la carta predeterminada.';

create or replace function public.saas_carta_personalizacion_admin(p_sucursal uuid)
returns table (
  sucursal_id uuid,
  tenant_id uuid,
  enabled boolean,
  config jsonb,
  updated_by uuid,
  updated_at timestamptz
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.saas_es_superadmin() then
    raise exception 'Sólo el equipo DevTeam puede administrar personalizaciones avanzadas' using errcode = '42501';
  end if;
  return query
    select c.sucursal_id, c.tenant_id, c.enabled, c.config, c.updated_by, c.updated_at
      from public.carta_customizaciones c
     where c.sucursal_id = p_sucursal;
end;
$$;

create or replace function public.saas_carta_personalizacion_guardar(
  p_sucursal uuid,
  p_enabled boolean,
  p_config jsonb
)
returns public.carta_customizaciones
language plpgsql security definer set search_path = public
as $$
declare
  v_tenant uuid;
  v_row public.carta_customizaciones;
begin
  if not public.saas_es_superadmin() then
    raise exception 'Sólo el equipo DevTeam puede guardar personalizaciones avanzadas' using errcode = '42501';
  end if;
  if p_sucursal is null or p_config is null or jsonb_typeof(p_config) <> 'object' then
    raise exception 'CONFIGURACION_INVALIDA' using errcode = '22023';
  end if;
  if length(p_config::text) > 50000 then
    raise exception 'CONFIGURACION_DEMASIADO_GRANDE' using errcode = '22023';
  end if;
  select s.restaurante_id into v_tenant
    from public.saas_sucursales s
   where s.id = p_sucursal;
  if v_tenant is null then
    raise exception 'SUCURSAL_NO_ENCONTRADA' using errcode = '22023';
  end if;
  insert into public.carta_customizaciones (sucursal_id, tenant_id, enabled, config, updated_by, updated_at)
  values (p_sucursal, v_tenant, coalesce(p_enabled, false), p_config, auth.uid(), now())
  on conflict (sucursal_id) do update set
    tenant_id = excluded.tenant_id,
    enabled = excluded.enabled,
    config = excluded.config,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.saas_carta_personalizacion_reset(p_sucursal uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  if not public.saas_es_superadmin() then
    raise exception 'Sólo el equipo DevTeam puede restablecer personalizaciones avanzadas' using errcode = '42501';
  end if;
  update public.carta_customizaciones
     set enabled = false, updated_by = auth.uid(), updated_at = now()
   where sucursal_id = p_sucursal;
  return found;
end;
$$;

revoke all on function public.carta_personalizacion_publica(uuid) from public;
grant execute on function public.carta_personalizacion_publica(uuid) to anon, authenticated, service_role;
revoke all on function public.saas_carta_personalizacion_admin(uuid) from public;
grant execute on function public.saas_carta_personalizacion_admin(uuid) to authenticated, service_role;
revoke all on function public.saas_carta_personalizacion_guardar(uuid, boolean, jsonb) from public;
grant execute on function public.saas_carta_personalizacion_guardar(uuid, boolean, jsonb) to authenticated, service_role;
revoke all on function public.saas_carta_personalizacion_reset(uuid) from public;
grant execute on function public.saas_carta_personalizacion_reset(uuid) to authenticated, service_role;
