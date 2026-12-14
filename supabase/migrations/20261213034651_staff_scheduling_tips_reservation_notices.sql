begin;

create table public.staff_weekly_shifts (
  id uuid primary key default gen_random_uuid(),
  sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade,
  tenant_id uuid not null,
  staff_id uuid not null references public.staff(id) on delete cascade,
  week_start date not null,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  note text not null default '' check (length(note) <= 240),
  updated_at timestamptz not null default now(),
  constraint staff_weekly_shifts_branch_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id) on delete cascade,
  constraint staff_weekly_shifts_monday check (extract(isodow from week_start)=1),
  constraint staff_weekly_shifts_time check (ends_at > starts_at),
  constraint staff_weekly_shifts_unique_slot unique (sucursal_id,staff_id,week_start,weekday)
);
create index staff_weekly_shifts_branch_week on public.staff_weekly_shifts(sucursal_id,week_start,weekday);
revoke all on public.staff_weekly_shifts from public,anon,authenticated;
alter table public.staff_weekly_shifts enable row level security;

create table public.staff_tip_settings (
  sucursal_id uuid primary key references public.saas_sucursales(id) on delete cascade,
  tenant_id uuid not null,
  payout_period text not null default 'quincenal' check (payout_period in ('diario','quincenal')),
  fortnight_anchor date not null default date '2026-01-05',
  updated_at timestamptz not null default now(),
  constraint staff_tip_settings_branch_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id) on delete cascade
);
revoke all on public.staff_tip_settings from public,anon,authenticated;
alter table public.staff_tip_settings enable row level security;

create table public.local_reserva_alertas (
  id uuid primary key default gen_random_uuid(),
  sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade,
  tenant_id uuid not null,
  reserva_id uuid not null unique references public.local_reservas(id) on delete cascade,
  created_at timestamptz not null default now(),
  leida_at timestamptz,
  constraint local_reserva_alertas_branch_tenant_fk foreign key(sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id) on delete cascade
);
create index local_reserva_alertas_branch_unread on public.local_reserva_alertas(sucursal_id,created_at desc) where leida_at is null;
revoke all on public.local_reserva_alertas from public,anon,authenticated;
alter table public.local_reserva_alertas enable row level security;

create or replace function public.local_reserva_alerta_crear()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.local_reserva_alertas(sucursal_id,tenant_id,reserva_id)
  select new.sucursal_id,s.restaurante_id,new.id from public.saas_sucursales s where s.id=new.sucursal_id
  on conflict(reserva_id) do nothing;
  return new;
end; $$;
revoke all on function public.local_reserva_alerta_crear() from public,anon,authenticated;
create trigger local_reserva_alerta_after_insert after insert on public.local_reservas
for each row execute function public.local_reserva_alerta_crear();
insert into public.local_reserva_alertas(sucursal_id,tenant_id,reserva_id)
select r.sucursal_id,s.restaurante_id,r.id
from public.local_reservas r join public.saas_sucursales s on s.id=r.sucursal_id
where r.estado='pendiente'
on conflict(reserva_id) do nothing;

create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
create or replace function private.staff_feature_context(p_token text,p_slug text,p_manager boolean default false)
returns table(sucursal_id uuid,tenant_id uuid,staff_id uuid,staff_role public.app_role)
language plpgsql stable security definer set search_path=public,private,extensions,pg_temp as $$
declare v_branch public.saas_sucursales%rowtype; v_staff public.staff%rowtype; v_token text; v_header_slug text;
begin
  v_token:=coalesce(nullif(p_token,''),public.pos_request_token());
  v_header_slug:=nullif(current_setting('request.headers',true)::json->>'x-pos-sucursal','');
  if p_slug is null or length(p_slug)>80 or (v_header_slug is not null and v_header_slug<>p_slug) then raise exception 'SUCURSAL_INVALIDA' using errcode='42501'; end if;
  select * into v_branch from public.saas_sucursales where slug=p_slug and not coalesce(archivada,false);
  if v_branch.id is null then raise exception 'SUCURSAL_INVALIDA' using errcode='42501'; end if;
  select s.* into v_staff from public.staff_sessions ss join public.staff s on s.id=ss.staff_id
    where v_token is not null and ss.token_hash=public.pos_hash_token(v_token) and ss.revoked_at is null and ss.expires_at>now() and s.active limit 1;
  if v_staff.id is not null then
    if v_staff.sucursal_id<>v_branch.id or v_staff.tenant_id<>v_branch.restaurante_id then raise exception 'SIN_PERMISO' using errcode='42501'; end if;
    if p_manager and (v_staff.role<>'admin' or not ('admin'=any(v_staff.views))) then raise exception 'SIN_PERMISO' using errcode='42501'; end if;
    return query select v_branch.id,v_branch.restaurante_id,v_staff.id,v_staff.role; return;
  end if;
  if auth.uid() is null or not public.pos_es_admin_autenticado() or not public.tenant_rls_can_access(v_branch.id) or not public.pos_session_can_view_any(array['admin']) then raise exception 'SIN_PERMISO' using errcode='42501'; end if;
  return query select v_branch.id,v_branch.restaurante_id,auth.uid(),'admin'::public.app_role;
end; $$;
revoke all on function private.staff_feature_context(text,text,boolean) from public,anon,authenticated;

create or replace function public.staff_weekly_schedule(p_slug text,p_token text default null)
returns jsonb language plpgsql stable security definer set search_path=public,private,pg_temp as $$
declare c record; result jsonb; from_week date:=date_trunc('week',current_date)::date;
begin
  select * into c from private.staff_feature_context(p_token,p_slug,false);
  if c.staff_role='admin' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.week_start,x.weekday,x.starts_at,x.staff_name),'[]'::jsonb) into result
    from (select sh.id,sh.week_start,sh.weekday,sh.starts_at,sh.ends_at,sh.note,sh.staff_id,s.name staff_name from public.staff_weekly_shifts sh join public.staff s on s.id=sh.staff_id where sh.sucursal_id=c.sucursal_id and sh.tenant_id=c.tenant_id and sh.week_start>=from_week and sh.week_start<from_week+84 and s.active) x;
  else
    select coalesce(jsonb_agg(to_jsonb(x) order by x.week_start,x.weekday,x.starts_at),'[]'::jsonb) into result
    from (select sh.id,sh.week_start,sh.weekday,sh.starts_at,sh.ends_at,sh.note,sh.staff_id,s.name staff_name from public.staff_weekly_shifts sh join public.staff s on s.id=sh.staff_id where sh.sucursal_id=c.sucursal_id and sh.tenant_id=c.tenant_id and sh.staff_id=c.staff_id and sh.week_start>=from_week and sh.week_start<from_week+84) x;
  end if;
  return jsonb_build_object('turnos',result,'jefatura',c.staff_role='admin');
end; $$;
revoke all on function public.staff_weekly_schedule(text,text) from public;
grant execute on function public.staff_weekly_schedule(text,text) to anon,authenticated;

create or replace function public.staff_weekly_shift_save(p_slug text,p_token text,p_staff_id uuid,p_week_start date,p_weekday integer,p_starts_at time,p_ends_at time,p_note text default '')
returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$
declare c record; result uuid;
begin
  select * into c from private.staff_feature_context(p_token,p_slug,true);
  if p_week_start is null or extract(isodow from p_week_start)<>1 or p_weekday is null or p_weekday not between 0 and 6 or p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at or length(coalesce(p_note,''))>240 then raise exception 'TURNO_INVALIDO'; end if;
  if not exists(select 1 from public.staff s where s.id=p_staff_id and s.sucursal_id=c.sucursal_id and s.tenant_id=c.tenant_id and s.active and s.role='garzon') then raise exception 'PERSONAL_NO_DISPONIBLE' using errcode='42501'; end if;
  insert into public.staff_weekly_shifts(sucursal_id,tenant_id,staff_id,week_start,weekday,starts_at,ends_at,note) values(c.sucursal_id,c.tenant_id,p_staff_id,p_week_start,p_weekday,p_starts_at,p_ends_at,coalesce(p_note,''))
  on conflict(sucursal_id,staff_id,week_start,weekday) do update set starts_at=excluded.starts_at,ends_at=excluded.ends_at,note=excluded.note,updated_at=now() returning id into result;
  return result;
end; $$;
revoke all on function public.staff_weekly_shift_save(text,text,uuid,date,integer,time,time,text) from public;
grant execute on function public.staff_weekly_shift_save(text,text,uuid,date,integer,time,time,text) to anon,authenticated;

create or replace function public.staff_weekly_shift_delete(p_slug text,p_token text,p_shift_id uuid)
returns boolean language plpgsql security definer set search_path=public,private,pg_temp as $$
declare c record; n integer;
begin select * into c from private.staff_feature_context(p_token,p_slug,true); delete from public.staff_weekly_shifts where id=p_shift_id and sucursal_id=c.sucursal_id and tenant_id=c.tenant_id; get diagnostics n=row_count; return n>0; end; $$;
revoke all on function public.staff_weekly_shift_delete(text,text,uuid) from public;
grant execute on function public.staff_weekly_shift_delete(text,text,uuid) to anon,authenticated;

create or replace function public.staff_weekly_shift_repeat(p_slug text,p_token text,p_from date,p_to date)
returns integer language plpgsql security definer set search_path=public,private,pg_temp as $$
declare c record; n integer;
begin
  select * into c from private.staff_feature_context(p_token,p_slug,true);
  if p_from is null or p_to is null or extract(isodow from p_from)<>1 or extract(isodow from p_to)<>1 or p_to<=p_from or p_to>p_from+56 then raise exception 'SEMANA_INVALIDA'; end if;
  insert into public.staff_weekly_shifts(sucursal_id,tenant_id,staff_id,week_start,weekday,starts_at,ends_at,note) select sucursal_id,tenant_id,staff_id,p_to,weekday,starts_at,ends_at,note from public.staff_weekly_shifts where sucursal_id=c.sucursal_id and tenant_id=c.tenant_id and week_start=p_from
  on conflict(sucursal_id,staff_id,week_start,weekday) do update set starts_at=excluded.starts_at,ends_at=excluded.ends_at,note=excluded.note,updated_at=now(); get diagnostics n=row_count; return n;
end; $$;
revoke all on function public.staff_weekly_shift_repeat(text,text,date,date) from public;
grant execute on function public.staff_weekly_shift_repeat(text,text,date,date) to anon,authenticated;

create or replace function public.staff_tip_settings_get(p_slug text,p_token text default null)
returns jsonb language plpgsql stable security definer set search_path=public,private,pg_temp as $$
declare c record; result jsonb;
begin select * into c from private.staff_feature_context(p_token,p_slug,false); select to_jsonb(t) into result from public.staff_tip_settings t where t.sucursal_id=c.sucursal_id; return coalesce(result,jsonb_build_object('payout_period','quincenal','fortnight_anchor','2026-01-05')); end; $$;
revoke all on function public.staff_tip_settings_get(text,text) from public;
grant execute on function public.staff_tip_settings_get(text,text) to anon,authenticated;

create or replace function public.staff_tip_settings_save(p_slug text,p_token text,p_period text,p_anchor date)
returns jsonb language plpgsql security definer set search_path=public,private,pg_temp as $$
declare c record; result jsonb;
begin select * into c from private.staff_feature_context(p_token,p_slug,true); if p_period is null or p_period not in ('diario','quincenal') or p_anchor is null then raise exception 'PERIODO_INVALIDO'; end if;
  insert into public.staff_tip_settings(sucursal_id,tenant_id,payout_period,fortnight_anchor) values(c.sucursal_id,c.tenant_id,p_period,p_anchor) on conflict(sucursal_id) do update set tenant_id=excluded.tenant_id,payout_period=excluded.payout_period,fortnight_anchor=excluded.fortnight_anchor,updated_at=now() returning to_jsonb(staff_tip_settings.*) into result; return result;
end; $$;
revoke all on function public.staff_tip_settings_save(text,text,text,date) from public;
grant execute on function public.staff_tip_settings_save(text,text,text,date) to anon,authenticated;

create or replace function public.staff_tips_history(p_slug text,p_token text,p_from date,p_to date,p_staff_id uuid default null)
returns table(id uuid,ticket text,table_code text,method text,amount integer,tip integer,waiter_id uuid,waiter_name text,created_at timestamptz)
language plpgsql stable security definer set search_path=public,private,pg_temp as $$
declare c record; v_staff uuid;
begin
  select * into c from private.staff_feature_context(p_token,p_slug,false);
  if p_from is null or p_to is null or p_to<p_from or p_to>p_from+365 then raise exception 'RANGO_INVALIDO'; end if;
  if c.staff_role='admin' then v_staff:=p_staff_id; else if p_staff_id is not null and p_staff_id<>c.staff_id then raise exception 'SIN_PERMISO' using errcode='42501'; end if; v_staff:=c.staff_id; end if;
  if v_staff is not null and not exists(select 1 from public.staff s where s.id=v_staff and s.sucursal_id=c.sucursal_id and s.tenant_id=c.tenant_id) then raise exception 'PERSONAL_NO_DISPONIBLE' using errcode='42501'; end if;
  return query select p.id,p.ticket,p.table_code,p.method,p.amount,p.tip,p.waiter_id,coalesce(s.name,p.waiter_name,'Garzón'),p.created_at from public.payments p left join public.staff s on s.id=p.waiter_id and s.sucursal_id=c.sucursal_id where p.sucursal_id=c.sucursal_id and p.tenant_id=c.tenant_id and p.created_at>=p_from::timestamptz and p.created_at<(p_to+1)::timestamptz and (v_staff is null or p.waiter_id=v_staff) and p.voided_at is null order by p.created_at desc limit 2000;
end; $$;
revoke all on function public.staff_tips_history(text,text,date,date,uuid) from public;
grant execute on function public.staff_tips_history(text,text,date,date,uuid) to anon,authenticated;

create or replace function public.local_reservation_alerts(p_slug text,p_token text default null)
returns jsonb language plpgsql stable security definer set search_path=public,private,pg_temp as $$
declare c record; result jsonb;
begin select * into c from private.staff_feature_context(p_token,p_slug,true);
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into result from (select a.id,a.reserva_id,a.created_at,a.leida_at,r.nombre,r.telefono,r.email,r.fecha,r.personas,r.notas,r.estado from public.local_reserva_alertas a join public.local_reservas r on r.id=a.reserva_id where a.sucursal_id=c.sucursal_id and a.tenant_id=c.tenant_id order by a.created_at desc limit 100) x;
  return jsonb_build_object('alertas',result,'no_leidas',(select count(*) from public.local_reserva_alertas where sucursal_id=c.sucursal_id and tenant_id=c.tenant_id and leida_at is null));
end; $$;
revoke all on function public.local_reservation_alerts(text,text) from public;
grant execute on function public.local_reservation_alerts(text,text) to anon,authenticated;

create or replace function public.local_reservation_alert_read(p_slug text,p_token text,p_alert_id uuid)
returns boolean language plpgsql security definer set search_path=public,private,pg_temp as $$
declare c record; n integer;
begin select * into c from private.staff_feature_context(p_token,p_slug,true); update public.local_reserva_alertas set leida_at=coalesce(leida_at,now()) where id=p_alert_id and sucursal_id=c.sucursal_id and tenant_id=c.tenant_id; get diagnostics n=row_count; return n>0; end; $$;
revoke all on function public.local_reservation_alert_read(text,text,uuid) from public;
grant execute on function public.local_reservation_alert_read(text,text,uuid) to anon,authenticated;

create or replace function public.staff_stats(p_days integer default 15,p_token text default null)
returns table(waiter_id uuid,name text,mesas bigint,ventas numeric,propinas numeric,comensales bigint,ticket_promedio numeric,minutos_promedio numeric,minutos_minimo integer,minutos_maximo integer,propina_porcentaje numeric)
language plpgsql stable security definer set search_path=public,private,extensions,pg_temp as $$
declare v_actor record; v_days integer:=greatest(1,least(coalesce(p_days,15),120)); v_sucursal uuid:=public.pos_sucursal_actual(); v_tenant uuid;
begin
  select * into v_actor from public.pos_actor(coalesce(p_token,public.pos_request_token()));
  select restaurante_id into v_tenant from public.saas_sucursales where id=v_sucursal and not coalesce(archivada,false);
  if v_tenant is null or not public.tenant_rls_can_access(v_sucursal) then raise exception 'SIN_PERMISO' using errcode='42501'; end if;
  if v_actor.staff_id is not null and not exists(select 1 from public.staff s where s.id=v_actor.staff_id and s.sucursal_id=v_sucursal and s.tenant_id=v_tenant and (v_actor.role<>'admin' or 'admin'=any(v_actor.views))) then raise exception 'SIN_PERMISO' using errcode='42501'; end if;
  return query with base as (select p.waiter_id,coalesce(s.name,p.waiter_name,'Garzón') waiter_name,coalesce(p.amount,0)::numeric amount,coalesce(p.tip,0)::numeric tip,coalesce(p.guests,0)::bigint guests,p.service_minutes from public.payments p left join public.staff s on s.id=p.waiter_id and s.sucursal_id=v_sucursal where p.sucursal_id=v_sucursal and p.tenant_id=v_tenant and p.waiter_id is not null and p.voided_at is null and p.created_at>=(now()-(v_days||' days')::interval) and (v_actor.role='admin' or p.waiter_id=v_actor.staff_id))
  select b.waiter_id,min(b.waiter_name),count(*)::bigint,sum(b.amount),sum(b.tip),sum(b.guests),round(sum(b.amount)/nullif(count(*),0)),round(avg(b.service_minutes) filter(where b.service_minutes>0)),min(b.service_minutes) filter(where b.service_minutes>0),max(b.service_minutes) filter(where b.service_minutes>0),round((sum(b.tip)*100.0)/nullif(sum(b.amount),0),1) from base b group by b.waiter_id order by sum(b.tip) desc;
end; $$;
revoke all on function public.staff_stats(integer,text) from public;
grant execute on function public.staff_stats(integer,text) to anon,authenticated;


-- Refuerza la identidad de BDM Lounge con el verde profundo de su portada.
-- Sólo completa el color si todavía no había una marca HEX elegida por el cliente.
update public.carta_theme t
set accent = 'lime',
    brand_hex = '#173d2a',
    header_blur = 4,
    updated_at = now()
from public.saas_sucursales s
where t.sucursal_id = s.id
  and t.tenant_id = s.restaurante_id
  and s.id = '155de1e5-a5d7-4e8f-b568-01b0197acb2e'::uuid
  and s.restaurante_id = '853d4dff-568a-41e8-bd84-fe4396f9fd50'::uuid
  and t.title = 'BDM Lounge'
  and coalesce(t.brand_hex, '') = '';

commit;
