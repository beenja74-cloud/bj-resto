-- Endurece RPC SECURITY DEFINER y operaciones de salón al tenant/sucursal.
begin;

-- Es un predicado interno: no debe ser un endpoint REST ejecutable por usuarios.
revoke execute on function public.saas_es_dueno(uuid) from public, anon, authenticated;

create or replace function public.admin_revoke_staff_sessions(p_staff_id uuid)
returns integer language plpgsql security definer
set search_path=public,extensions as $$
declare v_count integer; v_sucursal uuid;
begin
  select sucursal_id into v_sucursal from public.staff where id=p_staff_id;
  if v_sucursal is null or not public.saas_puede_administrar_sucursal(v_sucursal) then
    raise exception 'Personal fuera del tenant autorizado' using errcode='42501';
  end if;
  update public.staff_sessions set revoked_at=now() where staff_id=p_staff_id and revoked_at is null;
  get diagnostics v_count=row_count;
  return v_count;
end; $$;

create or replace function public.admin_set_staff_pin(p_staff_id uuid,p_pin text)
returns void language plpgsql security definer
set search_path=public,extensions as $$
declare v_sucursal uuid;
begin
  select sucursal_id into v_sucursal from public.staff where id=p_staff_id;
  if v_sucursal is null or not public.saas_puede_administrar_sucursal(v_sucursal) then
    raise exception 'Personal fuera del tenant autorizado' using errcode='42501';
  end if;
  if p_pin !~ '^[0-9]{6,8}$' then raise exception 'PIN 6-8 digitos'; end if;
  if exists (select 1 from public.staff s where s.id<>p_staff_id and s.sucursal_id=v_sucursal and s.pin_hash is not null and s.pin_hash=extensions.crypt(p_pin,s.pin_hash)) then
    raise exception 'PIN en uso en esta sucursal';
  end if;
  update public.staff set pin_hash=extensions.crypt(p_pin,extensions.gen_salt('bf')) where id=p_staff_id;
  update public.staff_sessions set revoked_at=now() where staff_id=p_staff_id and revoked_at is null;
end; $$;

create or replace function public.staff_roster(p_token text default null)
returns table(id uuid,name text,role public.app_role)
language plpgsql stable security definer set search_path=public,extensions as $$
declare v_actor record; v_sucursal uuid:=public.pos_sucursal_actual();
begin
  select * into v_actor from public.pos_actor(coalesce(p_token,public.pos_request_token()));
  return query select s.id,s.name,s.role from public.staff s
   where s.active and s.sucursal_id=v_sucursal
     and (v_actor.role='admin' or s.role in ('garzon','admin')) order by s.name;
end; $$;

create or replace function public.staff_stats(p_days integer default 15,p_token text default null)
returns table(waiter_id uuid,name text,mesas bigint,ventas numeric,propinas numeric,comensales bigint,ticket_promedio numeric,minutos_promedio numeric,minutos_minimo integer,minutos_maximo integer,propina_porcentaje numeric)
language plpgsql stable security definer set search_path=public,extensions as $$
declare v_actor record; v_days integer:=greatest(1,least(coalesce(p_days,15),120)); v_sucursal uuid:=public.pos_sucursal_actual();
begin
  select * into v_actor from public.pos_actor(coalesce(p_token,public.pos_request_token()));
  return query with base as (
    select p.waiter_id,coalesce(s.name,p.waiter_name,'Garzón') waiter_name,coalesce(p.amount,0)::numeric amount,coalesce(p.tip,0)::numeric tip,coalesce(p.guests,0)::bigint guests,p.service_minutes
    from public.payments p left join public.staff s on s.id=p.waiter_id
    where p.sucursal_id=v_sucursal and p.waiter_id is not null and p.created_at >= (now()-(greatest(1,v_days)||' days')::interval)
      and (v_actor.role='admin' or p.waiter_id=v_actor.staff_id)
  ) select b.waiter_id,min(b.waiter_name),count(*)::bigint,sum(b.amount),sum(b.tip),sum(b.guests),round(sum(b.amount)/nullif(count(*),0)),round(avg(b.service_minutes) filter(where b.service_minutes>0)),min(b.service_minutes) filter(where b.service_minutes>0),max(b.service_minutes) filter(where b.service_minutes>0),round((sum(b.tip)*100.0)/nullif(sum(b.amount),0),1) from base b group by b.waiter_id order by sum(b.tip) desc;
end; $$;

create or replace function public.staff_own_history(p_days integer default 15)
returns setof public.payments language sql stable security definer set search_path=public as $$
  with ctx as (select * from public.staff_ctx() limit 1)
  select p.* from public.payments p left join ctx on true
   where p.sucursal_id=public.pos_sucursal_actual()
     and p.created_at >= now()-(greatest(1,coalesce(p_days,15))||' days')::interval
     and (public.has_role(auth.uid(),'admin') or (select c.role from ctx c)='admin' or p.waiter_id=(select c.staff_id from ctx c) or p.cashier_id=(select c.staff_id from ctx c))
   order by p.created_at desc
$$;

create or replace function public.mesas_copiar(p_origen uuid,p_destino uuid)
returns integer language plpgsql security definer set search_path=public as $$
declare v_n integer:=0; v_origen_tenant uuid; v_destino_tenant uuid;
begin
  select restaurante_id into v_origen_tenant from public.saas_sucursales where id=p_origen;
  select restaurante_id into v_destino_tenant from public.saas_sucursales where id=p_destino;
  if v_origen_tenant is null or v_destino_tenant is null or v_origen_tenant is distinct from v_destino_tenant then raise exception 'Los locales deben pertenecer al mismo tenant' using errcode='42501'; end if;
  if not public.saas_puede_administrar_sucursal(p_origen) or not public.saas_puede_administrar_sucursal(p_destino) then raise exception 'Local fuera del tenant autorizado' using errcode='42501'; end if;
  if exists(select 1 from public.restaurant_tables where sucursal_id=p_destino) then return 0; end if;
  insert into public.restaurant_tables(code,seats,section_id,sucursal_id) select t.code,t.seats,null,p_destino from public.restaurant_tables t where t.sucursal_id=p_origen;
  get diagnostics v_n=row_count; return v_n;
end; $$;

create or replace function public.pos_sector_eliminar(p_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_sector public.sections%rowtype; v_abiertos integer;
begin
  if not public.pos_puede_editar_salon() then raise exception 'Sólo el administrador del local puede eliminar sectores' using errcode='42501'; end if;
  select * into v_sector from public.sections where id=p_id;
  if not found then return true; end if;
  if not public.tenant_rls_can_access(v_sector.sucursal_id) then raise exception 'Ese sector es de otro tenant' using errcode='42501'; end if;
  select count(*) into v_abiertos from public.orders o join public.restaurant_tables t on t.id=o.table_id where t.section_id=p_id and o.status='abierta';
  if v_abiertos>0 then raise exception 'Hay % pedido(s) abierto(s) en ese sector',v_abiertos using errcode='23503'; end if;
  delete from public.restaurant_tables where section_id=p_id;
  delete from public.sections where id=p_id;
  return true;
end; $$;

-- Cambiar vistas de staff sólo dentro de una sucursal administrable.
create or replace function public.saas_staff_vistas(p_staff uuid,p_vistas text[])
returns text[] language plpgsql security definer set search_path=public as $$
declare v_views text[]; v_sucursal uuid;
begin
  select sucursal_id into v_sucursal from public.staff where id=p_staff;
  if v_sucursal is null or not public.saas_puede_administrar_sucursal(v_sucursal) then raise exception 'Personal fuera del tenant autorizado' using errcode='42501'; end if;
  update public.staff s set views=public.saas_vistas_recortar(s.sucursal_id,coalesce(p_vistas,'{}'::text[])) where s.id=p_staff returning s.views into v_views;
  if v_views is null then raise exception 'No encontramos a esa persona'; end if;
  return v_views;
end; $$;

commit;
