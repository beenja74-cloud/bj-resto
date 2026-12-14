begin;
create table if not exists public.security_login_failure_signals (
  id uuid primary key default gen_random_uuid(),
  signal_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists security_login_failure_signals_recent_idx on public.security_login_failure_signals(signal_hash,created_at desc);
alter table public.security_login_failure_signals enable row level security;
alter table public.security_login_failure_signals force row level security;
revoke all on public.security_login_failure_signals from public,anon,authenticated;
grant all on public.security_login_failure_signals to service_role;

create or replace function public.security_alert_report_login_failure()
returns boolean language plpgsql security definer set search_path=public,extensions as $$
declare v_hash text; v_count integer; v_id uuid;
begin
  -- Nunca persistimos IP ni PIN: sólo una huella efímera del origen que PostgreSQL observa.
  v_hash := md5(coalesce(inet_client_addr()::text,'unknown'));
  insert into public.security_login_failure_signals(signal_hash) values(v_hash);
  delete from public.security_login_failure_signals where created_at < now()-interval '1 hour';
  select count(*) into v_count from public.security_login_failure_signals where signal_hash=v_hash and created_at >= now()-interval '10 minutes';
  if v_count >= 5 then
    v_id := public.security_alert_emit(null,null,'failed_login_burst','critical','Ráfaga de accesos fallidos','Se detectaron múltiples rechazos de PIN desde un mismo origen. Se omitieron IP, PIN y datos personales.','login-signal:'||v_hash,jsonb_build_object('window_minutes',10,'failed_attempts',v_count,'source','client_login_failure_signal'));
  end if;
  return true;
end;
$$;
revoke all on function public.security_alert_report_login_failure() from public;
grant execute on function public.security_alert_report_login_failure() to anon,authenticated;
commit;
