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
