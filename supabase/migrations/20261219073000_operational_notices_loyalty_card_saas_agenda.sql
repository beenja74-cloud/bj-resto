begin;

-- Avisos de cocina/barra: se leen por RPC para conservar el aislamiento por sucursal.
create table if not exists public.pos_operational_notices (
  id uuid primary key default gen_random_uuid(),
  sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade,
  station text not null check (station in ('cocina','barra')),
  kind text not null default 'cierre' check (kind in ('cierre','sin_insumos','aviso')),
  message text not null check (length(trim(message)) between 2 and 240),
  closes_at timestamptz,
  block_orders boolean not null default true,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists pos_operational_notices_branch_idx
  on public.pos_operational_notices(sucursal_id, station, active, closes_at);
revoke all on public.pos_operational_notices from public, anon, authenticated;
alter table public.pos_operational_notices enable row level security;

create or replace function public.pos_operational_can_manage(p_station text)
returns boolean language sql stable security definer
set search_path = public, extensions, pg_temp
as $$
  select p_station in ('cocina','barra')
    and (public.pos_puede_editar_salon() or public.pos_session_can_view('cocina'))
$$;

create or replace function public.pos_avisos_operativos_listar()
returns table(id uuid, station text, kind text, message text, closes_at timestamptz, block_orders boolean, active boolean, created_at timestamptz)
language sql stable security definer
set search_path = public, extensions, pg_temp
as $$
  select n.id,n.station,n.kind,n.message,n.closes_at,n.block_orders,n.active,n.created_at
    from public.pos_operational_notices n
   where n.sucursal_id=public.pos_local_de_trabajo()
     and n.active
     and (n.closes_at is null or n.closes_at >= now() - interval '30 minutes')
   order by n.station,n.created_at desc
   limit 20
$$;

create or replace function public.pos_aviso_operativo_guardar(
  p_station text, p_kind text, p_message text, p_closes_at timestamptz default null, p_block_orders boolean default true
)
returns public.pos_operational_notices
language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
declare v public.pos_operational_notices; v_branch uuid := public.pos_local_de_trabajo();
begin
  if v_branch is null or not public.pos_operational_can_manage(p_station) then
    raise exception 'SIN_PERMISO_AVISO' using errcode='42501';
  end if;
  if p_kind not in ('cierre','sin_insumos','aviso') or length(trim(coalesce(p_message,''))) < 2 then
    raise exception 'AVISO_INVALIDO' using errcode='22023';
  end if;
  update public.pos_operational_notices
     set active=false
   where sucursal_id=v_branch and station=p_station and active;
  insert into public.pos_operational_notices(sucursal_id,station,kind,message,closes_at,block_orders,created_by)
  values(v_branch,p_station,p_kind,left(trim(p_message),240),p_closes_at,coalesce(p_block_orders,true),auth.uid())
  returning * into v;
  return v;
end;
$$;

create or replace function public.pos_aviso_operativo_cerrar(p_id uuid)
returns boolean language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
begin
  update public.pos_operational_notices
     set active=false
   where id=p_id and sucursal_id=public.pos_local_de_trabajo()
     and public.pos_operational_can_manage(station);
  return found;
end;
$$;

-- Cualquier cliente (garzón, QR o reintento offline) queda protegido por la misma regla.
create or replace function public.pos_guard_operational_notice()
returns trigger language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
declare v_station text; v_notice record;
begin
  select case when coalesce(mi.station,'cocina')='barra' then 'barra' else 'cocina' end
    into v_station from public.menu_items mi where mi.id=new.item_id;
  select n.* into v_notice
    from public.pos_operational_notices n
   where n.sucursal_id=new.sucursal_id and n.station=v_station and n.active
     and n.block_orders
     and (n.closes_at is null or now() >= n.closes_at)
   order by n.created_at desc limit 1;
  if found then
    raise exception 'PEDIDOS_CERRADOS: %', v_notice.message using errcode='55000';
  end if;
  return new;
end;
$$;
drop trigger if exists pos_guard_operational_notice on public.order_lines;
create trigger pos_guard_operational_notice
before insert on public.order_lines
for each row execute function public.pos_guard_operational_notice();

-- Cocina/barra pueden marcar un producto agotado sin recibir permisos de catálogo completo.
create or replace function public.pos_menu_disponibilidad(p_item uuid, p_available boolean)
returns boolean language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if not (public.pos_puede_editar_salon() or public.pos_session_can_view('cocina')) then
    raise exception 'SIN_PERMISO_MENU' using errcode='42501';
  end if;
  update public.menu_items set available=coalesce(p_available,false)
   where id=p_item and sucursal_id=public.pos_local_de_trabajo();
  if not found then raise exception 'PRODUCTO_FUERA_DE_SUCURSAL' using errcode='42501'; end if;
  return true;
end;
$$;

-- Consulta pública mínima: no expone nombre, teléfono, correo ni consumo.
create or replace function public.pos_cliente_tarjeta_publica(p_slug text, p_telefono text)
returns table(nombre_mascarado text, sellos integer, meta integer, premio text, premio_lista boolean)
language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
declare v_branch uuid; v_tel text; v_meta integer := 10; v_premio text := '';
begin
  select id into v_branch from public.saas_sucursales where slug=trim(p_slug) and activa and not coalesce(archivada,false);
  if v_branch is null then raise exception 'LOCAL_NO_DISPONIBLE'; end if;
  v_tel := public.pos_cliente_tel(p_telefono);
  if v_tel is null or v_tel='' then return; end if;
  perform set_config('request.headers', jsonb_build_object('x-pos-sucursal',trim(p_slug))::text, true);
  select c.meta,c.premio into v_meta,v_premio from public.pos_fidelidad_config() c limit 1;
  return query
  select case when length(trim(c.nombre)) > 1 then left(trim(c.nombre),1)||repeat('•',greatest(1,length(trim(c.nombre))-1)) else 'Cliente' end,
         c.sellos,greatest(1,coalesce(v_meta,10)),coalesce(v_premio,''),c.sellos >= greatest(1,coalesce(v_meta,10))
    from public.pos_clientes c
   where c.sucursal_id=v_branch and c.telefono=v_tel and c.consentimiento_fidelidad
   limit 1;
end;
$$;

-- Agenda de reservas detallada sólo para dueños/superadmins autorizados por sucursal.
create or replace function public.saas_agenda_clientes(p_limite integer default 200)
returns table(id uuid, sucursal_id uuid, sucursal text, nombre text, telefono text, email text, fecha timestamptz, personas integer, notas text, estado text, created_at timestamptz)
language plpgsql stable security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if auth.uid() is null or public.saas_mi_rol(auth.uid()) not in ('dueno','superadmin') then
    raise exception 'SIN_PERMISO_AGENDA' using errcode='42501';
  end if;
  return query
  select r.id,r.sucursal_id,s.nombre,r.nombre,r.telefono,r.email,r.fecha,r.personas,r.notas,r.estado,r.created_at
    from public.local_reservas r
    join public.saas_sucursales s on s.id=r.sucursal_id
   where public.saas_puede_administrar_sucursal(r.sucursal_id,auth.uid())
   order by r.fecha desc
   limit greatest(1,least(coalesce(p_limite,200),500));
end;
$$;

revoke all on function public.pos_avisos_operativos_listar() from public;
revoke all on function public.pos_aviso_operativo_guardar(text,text,text,timestamptz,boolean) from public;
revoke all on function public.pos_aviso_operativo_cerrar(uuid) from public;
revoke all on function public.pos_menu_disponibilidad(uuid,boolean) from public;
revoke all on function public.pos_cliente_tarjeta_publica(text,text) from public;
revoke all on function public.saas_agenda_clientes(integer) from public;
grant execute on function public.pos_avisos_operativos_listar() to anon,authenticated;
grant execute on function public.pos_aviso_operativo_guardar(text,text,text,timestamptz,boolean) to anon,authenticated;
grant execute on function public.pos_aviso_operativo_cerrar(uuid) to anon,authenticated;
grant execute on function public.pos_menu_disponibilidad(uuid,boolean) to anon,authenticated;
grant execute on function public.pos_cliente_tarjeta_publica(text,text) to anon,authenticated;
grant execute on function public.saas_agenda_clientes(integer) to authenticated;

commit;
