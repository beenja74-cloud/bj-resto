-- Clientes, descuentos personalizados y beneficios por consumo.
-- Todo queda aislado por sucursal + tenant y sólo se modifica mediante RPC.

alter table public.pos_clientes add column if not exists avatar_seed text not null default '';
alter table public.pos_clientes add column if not exists avatar_url text not null default '';
alter table public.pos_clientes add column if not exists consentimiento_fidelidad boolean not null default false;
alter table public.pos_clientes add column if not exists consentimiento_concurso boolean not null default false;
alter table public.pos_clientes add column if not exists consentimiento_version text not null default '';
alter table public.pos_clientes add column if not exists consentimiento_fecha timestamptz;

create table if not exists public.pos_cliente_beneficios (
  id uuid primary key default gen_random_uuid(),
  sucursal_id uuid not null default public.pos_sucursal_actual(),
  tenant_id uuid,
  nombre text not null default '',
  comidas_meta integer not null default 10 check (comidas_meta between 1 and 100),
  minimo_por_visita integer not null default 20000 check (minimo_por_visita >= 0),
  recompensa text not null default '',
  activo boolean not null default true,
  prioridad integer not null default 100,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table if not exists public.pos_cliente_descuentos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.pos_clientes(id) on delete cascade,
  sucursal_id uuid not null default public.pos_sucursal_actual(),
  tenant_id uuid,
  tipo text not null check (tipo in ('monto','porcentaje')),
  valor integer not null check (valor > 0),
  motivo text not null default '',
  valido_hasta timestamptz,
  max_usos integer not null default 1 check (max_usos between 1 and 1000),
  usos integer not null default 0 check (usos >= 0),
  activo boolean not null default true,
  creado_por text not null default '',
  creado_en timestamptz not null default now()
);

create table if not exists public.pos_cliente_beneficios_otorgados (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.pos_clientes(id) on delete cascade,
  beneficio_id uuid not null references public.pos_cliente_beneficios(id) on delete cascade,
  sucursal_id uuid not null default public.pos_sucursal_actual(),
  tenant_id uuid,
  codigo text not null unique,
  visita_id uuid,
  recompensa text not null default '',
  otorgado_en timestamptz not null default now(),
  canjeado_en timestamptz,
  canjeado_por text
);

create index if not exists pos_cliente_descuentos_lookup on public.pos_cliente_descuentos(sucursal_id,cliente_id,activo);
create index if not exists pos_cliente_beneficios_lookup on public.pos_cliente_beneficios(sucursal_id,activo,prioridad);
create index if not exists pos_cliente_otorgados_lookup on public.pos_cliente_beneficios_otorgados(sucursal_id,cliente_id,canjeado_en);

alter table public.pos_cliente_beneficios enable row level security;
alter table public.pos_cliente_descuentos enable row level security;
alter table public.pos_cliente_beneficios_otorgados enable row level security;

create or replace function public.pos_cliente_guardar(
  p_telefono text, p_nombre text default '', p_email text default '', p_cumpleanos date default null,
  p_consentimiento_fidelidad boolean default false, p_consentimiento_concurso boolean default false,
  p_consentimiento_version text default 'clientes-v2'
) returns public.pos_clientes
language plpgsql security definer set search_path=public,extensions as $$
declare v_tel text := public.pos_cliente_tel(p_telefono); v_row public.pos_clientes; v_tenant uuid;
begin
  if not public.pos_session_can_view_any(array['caja','finanzas','admin']) then raise exception 'Sin permiso para registrar clientes'; end if;
  if v_tel is null then raise exception 'Escribe el teléfono del cliente'; end if;
  select restaurante_id into v_tenant from public.saas_sucursales where id=public.pos_sucursal_actual();
  insert into public.pos_clientes as c(telefono,nombre,email,cumpleanos,avatar_seed,consentimiento_fidelidad,consentimiento_concurso,consentimiento_version,consentimiento_fecha,sucursal_id,tenant_id)
  values(v_tel,left(coalesce(trim(p_nombre),''),80),lower(left(coalesce(trim(p_email),''),120)),p_cumpleanos,md5(v_tel),coalesce(p_consentimiento_fidelidad,false),coalesce(p_consentimiento_concurso,false),left(coalesce(p_consentimiento_version,'clientes-v2'),40),case when coalesce(p_consentimiento_fidelidad,false) or coalesce(p_consentimiento_concurso,false) then now() else null end,public.pos_sucursal_actual(),v_tenant)
  on conflict(telefono) do update set
    nombre=case when coalesce(trim(p_nombre),'')<>'' then left(trim(p_nombre),80) else c.nombre end,
    email=case when coalesce(trim(p_email),'')<>'' then lower(left(trim(p_email),120)) else c.email end,
    cumpleanos=coalesce(p_cumpleanos,c.cumpleanos),
    consentimiento_fidelidad=c.consentimiento_fidelidad or coalesce(p_consentimiento_fidelidad,false),
    consentimiento_concurso=c.consentimiento_concurso or coalesce(p_consentimiento_concurso,false),
    consentimiento_version=case when coalesce(p_consentimiento_fidelidad,false) or coalesce(p_consentimiento_concurso,false) then left(coalesce(p_consentimiento_version,'clientes-v2'),40) else c.consentimiento_version end,
    consentimiento_fecha=case when coalesce(p_consentimiento_fidelidad,false) or coalesce(p_consentimiento_concurso,false) then now() else c.consentimiento_fecha end
  returning * into v_row;
  return v_row;
end; $$;

create or replace function public.pos_cliente_beneficios_listar()
returns setof public.pos_cliente_beneficios language sql security definer set search_path=public,extensions as $$
select * from public.pos_cliente_beneficios where sucursal_id=public.pos_sucursal_actual() order by prioridad,comidas_meta,id $$;

create or replace function public.pos_cliente_beneficio_guardar(
  p_id uuid default null,p_nombre text default '',p_comidas_meta integer default 10,p_minimo_por_visita integer default 20000,
  p_recompensa text default '',p_activo boolean default true,p_prioridad integer default 100
) returns public.pos_cliente_beneficios language plpgsql security definer set search_path=public,extensions as $$
declare v_row public.pos_cliente_beneficios; v_tenant uuid;
begin
  if not public.pos_session_can_view_any(array['admin','finanzas']) then raise exception 'Sin permiso para configurar beneficios'; end if;
  select restaurante_id into v_tenant from public.saas_sucursales where id=public.pos_sucursal_actual();
  if p_id is null then
    insert into public.pos_cliente_beneficios(sucursal_id,tenant_id,nombre,comidas_meta,minimo_por_visita,recompensa,activo,prioridad)
    values(public.pos_sucursal_actual(),v_tenant,left(trim(p_nombre),120),greatest(1,least(100,p_comidas_meta)),greatest(0,p_minimo_por_visita),left(trim(p_recompensa),160),coalesce(p_activo,true),p_prioridad) returning * into v_row;
  else
    update public.pos_cliente_beneficios set nombre=left(trim(p_nombre),120),comidas_meta=greatest(1,least(100,p_comidas_meta)),minimo_por_visita=greatest(0,p_minimo_por_visita),recompensa=left(trim(p_recompensa),160),activo=coalesce(p_activo,true),prioridad=p_prioridad,actualizado_en=now() where id=p_id and sucursal_id=public.pos_sucursal_actual() returning * into v_row;
  end if;
  if v_row.id is null then raise exception 'Beneficio no encontrado'; end if;
  return v_row;
end; $$;

create or replace function public.pos_cliente_descuento_guardar(
  p_cliente_id uuid,p_tipo text,p_valor integer,p_motivo text default '',p_valido_hasta timestamptz default null,p_max_usos integer default 1
) returns public.pos_cliente_descuentos language plpgsql security definer set search_path=public,extensions as $$
declare v_row public.pos_cliente_descuentos; v_tenant uuid;
begin
  if not public.pos_session_can_view_any(array['caja','finanzas','admin']) then raise exception 'Sin permiso para otorgar descuentos'; end if;
  if p_tipo not in ('monto','porcentaje') then raise exception 'Tipo de descuento inválido'; end if;
  if p_tipo='porcentaje' and p_valor>100 then raise exception 'El porcentaje máximo es 100'; end if;
  if not exists(select 1 from public.pos_clientes where id=p_cliente_id and sucursal_id=public.pos_sucursal_actual()) then raise exception 'Cliente fuera de la sucursal'; end if;
  select restaurante_id into v_tenant from public.saas_sucursales where id=public.pos_sucursal_actual();
  insert into public.pos_cliente_descuentos(cliente_id,sucursal_id,tenant_id,tipo,valor,motivo,valido_hasta,max_usos,creado_por)
  values(p_cliente_id,public.pos_sucursal_actual(),v_tenant,p_tipo,greatest(1,p_valor),left(trim(p_motivo),160),p_valido_hasta,greatest(1,least(1000,p_max_usos)),coalesce((select email from auth.users where id=auth.uid()),'jefatura')) returning * into v_row;
  return v_row;
end; $$;

create or replace function public.pos_cliente_descuentos_listar(p_cliente_id uuid)
returns setof public.pos_cliente_descuentos language plpgsql security definer set search_path=public,extensions as $$
begin
  if not public.pos_session_can_view_any(array['caja','finanzas','admin']) then raise exception 'Sin permiso'; end if;
  return query select * from public.pos_cliente_descuentos where cliente_id=p_cliente_id and sucursal_id=public.pos_sucursal_actual() order by creado_en desc;
end; $$;

create or replace function public.pos_cliente_avatar_guardar(p_cliente_id uuid,p_avatar_seed text,p_avatar_url text default '')
returns public.pos_clientes language plpgsql security definer set search_path=public,extensions as $$
declare v_row public.pos_clientes;
begin
  if not public.pos_session_can_view_any(array['caja','finanzas','admin']) then raise exception 'Sin permiso'; end if;
  update public.pos_clientes set avatar_seed=left(trim(p_avatar_seed),80),avatar_url=left(trim(p_avatar_url),500) where id=p_cliente_id and sucursal_id=public.pos_sucursal_actual() returning * into v_row;
  if v_row.id is null then raise exception 'Cliente fuera de la sucursal'; end if;
  return v_row;
end; $$;

-- Cada visita sobre el mínimo de una regla otorga un beneficio independiente.
create or replace function public.pos_cliente_visita(p_cliente_id uuid,p_mesa text default '',p_total integer default 0,p_items jsonb default '[]'::jsonb,p_por text default '')
returns table(sellos integer,meta integer,premio text,premio_listo boolean)
language plpgsql security definer set search_path=public,extensions as $$
declare v_cliente public.pos_clientes; v_visita public.pos_cliente_visitas; v_meta integer; v_premio text; v_otorgados integer:=0; b record; v_codigo text;
begin
  if not public.pos_session_can_view_any(array['caja','finanzas','admin']) then raise exception 'Sin permiso para registrar la visita'; end if;
  select * into v_cliente from public.pos_clientes where id=p_cliente_id and sucursal_id=public.pos_sucursal_actual() for update;
  if not found then raise exception 'Ese cliente no existe en la sucursal'; end if;
  insert into public.pos_cliente_visitas(cliente_id,mesa,total,sellos,items,registrado_por,sucursal_id,tenant_id)
  values(p_cliente_id,left(trim(p_mesa),12),greatest(0,p_total),1,coalesce(p_items,'[]'::jsonb),left(trim(p_por),60),public.pos_sucursal_actual(),v_cliente.tenant_id) returning * into v_visita;
  update public.pos_clientes set sellos=sellos+1,visitas=visitas+1,total_gastado=total_gastado+greatest(0,p_total),ultima_visita=now() where id=p_cliente_id returning * into v_cliente;
  for b in select * from public.pos_cliente_beneficios where sucursal_id=public.pos_sucursal_actual() and activo order by prioridad,comidas_meta loop
    if p_total >= b.minimo_por_visita and floor((select count(*) from public.pos_cliente_visitas where cliente_id=p_cliente_id and sucursal_id=public.pos_sucursal_actual() and total>=b.minimo_por_visita)::numeric / b.comidas_meta) > (select count(*) from public.pos_cliente_beneficios_otorgados where cliente_id=p_cliente_id and beneficio_id=b.id) then
      v_codigo := upper(substr(md5(random()::text||clock_timestamp()::text),1,10));
      insert into public.pos_cliente_beneficios_otorgados(cliente_id,beneficio_id,sucursal_id,tenant_id,codigo,visita_id,recompensa) values(p_cliente_id,b.id,public.pos_sucursal_actual(),v_cliente.tenant_id,v_codigo,v_visita.id,b.recompensa);
      if v_otorgados=0 then v_meta:=b.comidas_meta; v_premio:=b.recompensa; end if;
      v_otorgados:=v_otorgados+1;
    end if;
  end loop;
  return query select v_cliente.sellos,coalesce(v_meta,10),coalesce(v_premio,''),v_otorgados>0;
end; $$;

revoke all on function public.pos_cliente_guardar(text,text,text,date,boolean,boolean,text) from public;
revoke all on function public.pos_cliente_beneficios_listar() from public;
revoke all on function public.pos_cliente_beneficio_guardar(uuid,text,integer,integer,text,boolean,integer) from public;
revoke all on function public.pos_cliente_descuento_guardar(uuid,text,integer,text,timestamptz,integer) from public;
revoke all on function public.pos_cliente_descuentos_listar(uuid) from public;
revoke all on function public.pos_cliente_avatar_guardar(uuid,text,text) from public;
revoke all on function public.pos_cliente_visita(uuid,text,integer,jsonb,text) from public;
grant execute on function public.pos_cliente_guardar(text,text,text,date,boolean,boolean,text) to authenticated,service_role;
grant execute on function public.pos_cliente_beneficios_listar() to authenticated,service_role;
grant execute on function public.pos_cliente_beneficio_guardar(uuid,text,integer,integer,text,boolean,integer) to authenticated,service_role;
grant execute on function public.pos_cliente_descuento_guardar(uuid,text,integer,text,timestamptz,integer) to authenticated,service_role;
grant execute on function public.pos_cliente_descuentos_listar(uuid) to authenticated,service_role;
grant execute on function public.pos_cliente_avatar_guardar(uuid,text,text) to authenticated,service_role;
grant execute on function public.pos_cliente_visita(uuid,text,integer,jsonb,text) to authenticated,service_role;
