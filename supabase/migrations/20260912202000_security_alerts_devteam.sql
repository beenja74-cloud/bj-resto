-- Alertas automáticas de seguridad para DevTeam.
-- No guarda IP, PIN, correo ni payloads sensibles; sólo contexto mínimo sanitizado.
begin;

create table if not exists public.security_alerts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.saas_restaurantes(id) on delete cascade,
  sucursal_id uuid references public.saas_sucursales(id) on delete cascade,
  event_type text not null check (event_type in ('failed_login_burst','rls_anomaly','unauthorized_access','worker_security_error')),
  severity text not null check (severity in ('info','warning','critical')),
  title text not null check (length(title) between 3 and 180),
  summary text not null check (length(summary) between 3 and 500),
  dedupe_key text not null check (length(dedupe_key) between 3 and 180),
  details jsonb not null default '{}'::jsonb check (pg_column_size(details) <= 8192),
  status text not null default 'open' check (status in ('open','acknowledged','resolved','dismissed')),
  occurrences integer not null default 1 check (occurrences > 0),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  acknowledged_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists security_alerts_open_dedupe_idx on public.security_alerts (coalesce(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid), coalesce(sucursal_id,'00000000-0000-0000-0000-000000000000'::uuid), dedupe_key, status) where status in ('open','acknowledged');
create index if not exists security_alerts_last_seen_idx on public.security_alerts(last_seen_at desc);
create index if not exists security_alerts_scope_idx on public.security_alerts(tenant_id,sucursal_id,last_seen_at desc);

alter table public.security_alerts enable row level security;
alter table public.security_alerts force row level security;
revoke all on public.security_alerts from public, anon, authenticated;
grant all on public.security_alerts to service_role;

create or replace function public.security_alert_emit(
  p_tenant uuid,
  p_sucursal uuid,
  p_event_type text,
  p_severity text,
  p_title text,
  p_summary text,
  p_dedupe_key text,
  p_details jsonb default '{}'::jsonb
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
  if p_details is null or pg_column_size(p_details) > 8192 then raise exception 'SECURITY_ALERT_DETAILS_TOO_LARGE'; end if;
  insert into public.security_alerts(tenant_id,sucursal_id,event_type,severity,title,summary,dedupe_key,details)
  values(p_tenant,p_sucursal,p_event_type,p_severity,left(trim(p_title),180),left(trim(p_summary),500),left(trim(p_dedupe_key),180),p_details)
  on conflict (coalesce(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid), coalesce(sucursal_id,'00000000-0000-0000-0000-000000000000'::uuid), dedupe_key, status) where status in ('open','acknowledged')
  do update set occurrences=security_alerts.occurrences+1,last_seen_at=now(),updated_at=now(),severity=excluded.severity,summary=excluded.summary,details=excluded.details
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.security_alert_emit(uuid,uuid,text,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.security_alert_emit(uuid,uuid,text,text,text,text,text,jsonb) to service_role;

create or replace function public.security_alert_failed_login_burst() returns trigger language plpgsql security definer set search_path=public as $$
declare v_count integer; v_tenant uuid; v_sucursal uuid; v_subject text;
begin
  if coalesce(new.success,false) then return new; end if;
  select count(*) into v_count from public.staff_login_attempts a
    where a.attempted_at >= now()-interval '10 minutes'
      and not coalesce(a.success,false)
      and ((new.staff_id is not null and a.staff_id=new.staff_id) or (new.device_id is not null and a.device_id=new.device_id) or (new.staff_id is null and new.device_id is null));
  if v_count < 5 then return new; end if;
  select s.tenant_id,s.sucursal_id into v_tenant,v_sucursal from public.staff s where s.id=new.staff_id;
  v_subject := case when new.staff_id is not null then 'staff:'||new.staff_id::text when new.device_id is not null then 'device:'||md5(new.device_id) else 'unknown' end;
  perform public.security_alert_emit(v_tenant,v_sucursal,'failed_login_burst','critical','Ráfaga de accesos fallidos','Se detectaron '||v_count||' intentos fallidos en 10 minutos. Se omitieron IP, PIN y datos personales.','failed-login:'||v_subject,jsonb_build_object('window_minutes',10,'failed_attempts',v_count,'source','staff_login_attempts'));
  return new;
end;
$$;
drop trigger if exists security_alert_failed_login_burst on public.staff_login_attempts;
create trigger security_alert_failed_login_burst after insert on public.staff_login_attempts for each row execute function public.security_alert_failed_login_burst();

create or replace function public.security_alerts_list(p_limit integer default 100)
returns table(id uuid,tenant_id uuid,sucursal_id uuid,event_type text,severity text,title text,summary text,dedupe_key text,details jsonb,status text,occurrences integer,first_seen_at timestamptz,last_seen_at timestamptz,acknowledged_at timestamptz)
language plpgsql security definer set search_path=public as $$
begin
  if not public.saas_es_superadmin() then raise exception 'SECURITY_ALERTS_DEVTEAM_ONLY'; end if;
  return query select a.id,a.tenant_id,a.sucursal_id,a.event_type,a.severity,a.title,a.summary,a.dedupe_key,a.details,a.status,a.occurrences,a.first_seen_at,a.last_seen_at,a.acknowledged_at from public.security_alerts a order by a.last_seen_at desc limit least(greatest(coalesce(p_limit,100),1),500);
end;
$$;
revoke all on function public.security_alerts_list(integer) from public,anon,authenticated;
grant execute on function public.security_alerts_list(integer) to authenticated;

create or replace function public.security_alert_ack(p_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  if not public.saas_es_superadmin() then raise exception 'SECURITY_ALERTS_DEVTEAM_ONLY'; end if;
  if p_status not in ('acknowledged','resolved','dismissed') then raise exception 'SECURITY_ALERT_STATUS_INVALID'; end if;
  update public.security_alerts set status=p_status,acknowledged_at=coalesce(acknowledged_at,now()),acknowledged_by=auth.uid(),updated_at=now() where id=p_id;
  return found;
end;
$$;
revoke all on function public.security_alert_ack(uuid,text) from public,anon;
grant execute on function public.security_alert_ack(uuid,text) to authenticated;

commit;
