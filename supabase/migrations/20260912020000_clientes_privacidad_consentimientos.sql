-- Clientes: consentimiento separado, derechos y métricas por sucursal.
-- Alineación técnica inicial con Ley 21.719 (Chile, vigente 01-12-2026) y
-- controles ARCO compatibles: finalidad, minimización, trazabilidad y aislamiento.

alter table public.pos_clientes
  add column if not exists consentimiento_fidelidad boolean not null default false,
  add column if not exists consentimiento_concurso boolean not null default false,
  add column if not exists consentimiento_fecha timestamptz,
  add column if not exists consentimiento_version text not null default 'clientes-v1',
  add column if not exists actualizado_en timestamptz not null default now();

drop index if exists public.pos_clientes_telefono_idx;
create unique index if not exists pos_clientes_sucursal_telefono_idx
  on public.pos_clientes (sucursal_id, telefono);

create index if not exists pos_clientes_concurso_idx
  on public.pos_clientes (sucursal_id, consentimiento_concurso)
  where consentimiento_concurso;

create table if not exists public.pos_cliente_privacidad_solicitudes (
  id uuid primary key default gen_random_uuid(),
  sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade,
  cliente_id uuid references public.pos_clientes(id) on delete set null,
  tipo text not null check (tipo in ('acceso','rectificacion','supresion','oposicion','portabilidad')),
  detalle text not null default '',
  estado text not null default 'pendiente' check (estado in ('pendiente','en_revision','resuelta','rechazada')),
  creado_en timestamptz not null default now(),
  resuelto_en timestamptz,
  resuelto_por text
);

create index if not exists pos_cliente_privacidad_sucursal_idx
  on public.pos_cliente_privacidad_solicitudes (sucursal_id, creado_en desc);

alter table public.pos_cliente_privacidad_solicitudes enable row level security;
drop policy if exists "privacidad solicitudes solo su local" on public.pos_cliente_privacidad_solicitudes;
create policy "privacidad solicitudes solo su local"
  on public.pos_cliente_privacidad_solicitudes
  as restrictive
  for all to anon, authenticated
  using (public.pos_ve_sucursal(sucursal_id))
  with check (public.pos_ve_sucursal(sucursal_id));

-- Nueva firma: la finalidad de concurso es opt-in independiente.
create or replace function public.pos_cliente_guardar(
  p_telefono text,
  p_nombre text default '',
  p_email text default '',
  p_cumpleanos date default null,
  p_consentimiento_fidelidad boolean default false,
  p_consentimiento_concurso boolean default false,
  p_consentimiento_version text default 'clientes-v1'
)
returns public.pos_clientes
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_tel text := public.pos_cliente_tel(p_telefono);
  v_row public.pos_clientes;
  v_nombre text := left(coalesce(trim(p_nombre), ''), 80);
  v_email text := lower(left(coalesce(trim(p_email), ''), 120));
begin
  if not public.pos_session_can_view_any(array['caja', 'finanzas', 'admin']) then
    raise exception 'Sin permiso para registrar clientes';
  end if;
  if v_tel is null then raise exception 'Escribe el teléfono del cliente'; end if;
  if coalesce(p_consentimiento_concurso, false) and v_nombre = '' then
    raise exception 'Para participar en el concurso necesitamos el nombre del cliente';
  end if;

  insert into public.pos_clientes as c (
    telefono, nombre, email, cumpleanos, consentimiento_fidelidad,
    consentimiento_concurso, consentimiento_fecha, consentimiento_version,
    actualizado_en, sucursal_id
  ) values (
    v_tel, v_nombre, v_email, p_cumpleanos, coalesce(p_consentimiento_fidelidad, false),
    coalesce(p_consentimiento_concurso, false), now(), left(coalesce(p_consentimiento_version, 'clientes-v1'), 40),
    now(), public.pos_sucursal_actual()
  )
  on conflict (sucursal_id, telefono) do update set
    nombre = case when v_nombre <> '' then v_nombre else c.nombre end,
    email = case when v_email <> '' then v_email else c.email end,
    cumpleanos = coalesce(p_cumpleanos, c.cumpleanos),
    consentimiento_fidelidad = c.consentimiento_fidelidad or coalesce(p_consentimiento_fidelidad, false),
    consentimiento_concurso = c.consentimiento_concurso or coalesce(p_consentimiento_concurso, false),
    consentimiento_fecha = case when coalesce(p_consentimiento_fidelidad, false) or coalesce(p_consentimiento_concurso, false) then now() else c.consentimiento_fecha end,
    consentimiento_version = left(coalesce(p_consentimiento_version, c.consentimiento_version), 40),
    actualizado_en = now()
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.pos_cliente_guardar(text,text,text,date,boolean,boolean,text) from public;
grant execute on function public.pos_cliente_guardar(text,text,text,date,boolean,boolean,text) to anon, authenticated;
revoke all on function public.pos_cliente_guardar(text,text,text,date) from public;

-- Solicitud interna registrada por el jefe para tramitar acceso, rectificación,
-- supresión, oposición o portabilidad con trazabilidad.
create or replace function public.pos_cliente_privacidad_solicitar(
  p_cliente_id uuid,
  p_tipo text,
  p_detalle text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_id uuid;
begin
  if not public.pos_session_can_view_any(array['admin','finanzas']) then
    raise exception 'Sin permiso para registrar solicitudes de privacidad';
  end if;
  insert into public.pos_cliente_privacidad_solicitudes (sucursal_id, cliente_id, tipo, detalle)
  values (public.pos_sucursal_actual(), p_cliente_id, p_tipo, left(coalesce(p_detalle, ''), 500))
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.pos_cliente_privacidad_solicitar(uuid,text,text) from public;
grant execute on function public.pos_cliente_privacidad_solicitar(uuid,text,text) to anon, authenticated;

-- Métricas para el equipo SaaS: agregadas por sucursal, sin nombres, teléfonos,
-- correos ni consumo individual.
create or replace function public.saas_clientes_metricas()
returns table (
  sucursal_id uuid,
  sucursal text,
  clientes bigint,
  con_fidelidad bigint,
  en_concursos bigint,
  visitas bigint,
  gasto_total bigint,
  solicitudes_pendientes bigint
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select s.id, s.nombre,
         count(c.id), count(c.id) filter (where c.consentimiento_fidelidad),
         count(c.id) filter (where c.consentimiento_concurso),
         coalesce(sum(c.visitas), 0), coalesce(sum(c.total_gastado), 0),
         (select count(*) from public.pos_cliente_privacidad_solicitudes r
           where r.sucursal_id = s.id and r.estado = 'pendiente')
    from public.saas_sucursales s
    left join public.pos_clientes c on c.sucursal_id = s.id
   where public.saas_es_admin(auth.uid()) and s.activa
   group by s.id, s.nombre
   order by s.nombre;
$$;

revoke all on function public.saas_clientes_metricas() from public;
grant execute on function public.saas_clientes_metricas() to authenticated;
