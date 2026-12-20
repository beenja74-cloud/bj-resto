begin;

-- La sucursal elegida explícitamente debe tener prioridad para una cuenta
-- autorizada; una sesión PIN vieja no debe secuestrar el contexto de Diego ni
-- impedir que el superadmin opere el tenant seleccionado.
create or replace function public.pos_actor_sucursal()
returns uuid
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v_session record;
  v_sucursal uuid;
  v_slug text;
begin
  if auth.uid() is not null then
    v_slug := public.pos_request_sucursal();
    if v_slug is not null then
      select s.id into v_sucursal
        from public.saas_sucursales s
       where s.slug = v_slug
       limit 1;
      if v_sucursal is not null and (
        public.saas_es_superadmin(auth.uid())
        or public.saas_puede_administrar_sucursal(v_sucursal, auth.uid())
      ) then
        return v_sucursal;
      end if;
    end if;
  end if;

  begin
    select * into v_session from public.pos_try_session(public.pos_request_token());
    if found and v_session.staff_id is not null then
      select s.sucursal_id into v_sucursal from public.staff s where s.id = v_session.staff_id;
      if v_sucursal is not null then return v_sucursal; end if;
    end if;
  exception when others then
    v_sucursal := null;
  end;

  if auth.uid() is not null then
    select u.sucursal_id into v_sucursal
      from public.saas_usuario_sucursal u
     where u.user_id = auth.uid()
     limit 1;
    if v_sucursal is not null then return v_sucursal; end if;
  end if;

  return (select c.sucursal_id from public.saas_config c where c.id);
end;
$function$;

create or replace function public.pos_puede_editar_salon()
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v_local uuid := public.pos_local_de_trabajo();
  v_staff record;
begin
  if v_local is null then return false; end if;
  if public.saas_es_superadmin() then return true; end if;

  -- Una sesión PIN sólo autoriza por sí misma si es admin. Si es garzón,
  -- seguimos evaluando la cuenta autenticada en vez de devolver false.
  select * into v_staff from public.pos_try_session(public.pos_request_token());
  if found and v_staff.role = 'admin' and public.pos_actor_sucursal() = v_local then
    return true;
  end if;

  if auth.uid() is null then return false; end if;
  if public.saas_puede_administrar_sucursal(v_local, auth.uid()) then return true; end if;

  return exists (
    select 1
      from public.saas_usuario_sucursal us
     where us.user_id = auth.uid()
       and us.sucursal_id = v_local
  );
end;
$function$;

-- Índices para las lecturas operativas por sucursal y fecha. Evitan que la
-- carga de equipo/mesas y estadísticas de garzones recorra todo el histórico.
create index if not exists restaurant_tables_sucursal_code_idx
  on public.restaurant_tables (sucursal_id, code);
create index if not exists sections_sucursal_sort_idx
  on public.sections (sucursal_id, sort);
create index if not exists staff_sucursal_active_idx
  on public.staff (sucursal_id, active, name);
create index if not exists payments_sucursal_created_waiter_idx
  on public.payments (sucursal_id, created_at desc, waiter_id);
create index if not exists orders_sucursal_status_created_idx
  on public.orders (sucursal_id, status, created_at desc);
create index if not exists kitchen_tickets_sucursal_status_created_idx
  on public.kitchen_tickets (sucursal_id, status, created_at desc);
create index if not exists order_lines_order_created_idx
  on public.order_lines (order_id, created_at);

-- La estadística no debe unir accidentalmente personal de otra sucursal.
create or replace function public.staff_stats(p_days integer default 15,p_token text default null)
returns table(waiter_id uuid,name text,mesas bigint,ventas numeric,propinas numeric,comensales bigint,ticket_promedio numeric,minutos_promedio numeric,minutos_minimo integer,minutos_maximo integer,propina_porcentaje numeric)
language plpgsql stable security definer set search_path=public,extensions as $$
declare v_actor record; v_days integer:=greatest(1,least(coalesce(p_days,15),120)); v_sucursal uuid:=public.pos_sucursal_actual();
begin
  select * into v_actor from public.pos_actor(coalesce(p_token,public.pos_request_token()));
  return query with base as (
    select p.waiter_id,coalesce(s.name,p.waiter_name,'Garzón') waiter_name,coalesce(p.amount,0)::numeric amount,coalesce(p.tip,0)::numeric tip,coalesce(p.guests,0)::bigint guests,p.service_minutes
    from public.payments p left join public.staff s on s.id=p.waiter_id and s.sucursal_id=v_sucursal
    where p.sucursal_id=v_sucursal and p.waiter_id is not null and p.created_at >= (now()-(greatest(1,v_days)||' days')::interval)
      and (v_actor.role='admin' or p.waiter_id=v_actor.staff_id)
  ) select b.waiter_id,min(b.waiter_name),count(*)::bigint,sum(b.amount),sum(b.tip),sum(b.guests),round(sum(b.amount)/nullif(count(*),0)),round(avg(b.service_minutes) filter(where b.service_minutes>0)),min(b.service_minutes) filter(where b.service_minutes>0),max(b.service_minutes) filter(where b.service_minutes>0),round((sum(b.tip)*100.0)/nullif(sum(b.amount),0),1) from base b group by b.waiter_id order by sum(b.tip) desc;
end; $$;

grant execute on function public.pos_actor_sucursal() to anon, authenticated, service_role;
grant execute on function public.pos_puede_editar_salon() to anon, authenticated, service_role;
grant execute on function public.staff_stats(integer,text) to anon, authenticated, service_role;

commit;
