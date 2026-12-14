-- Automatización comercial: la activación sigue siendo manual, la expiración es automática.

create or replace function public.pos_expire_demo_restaurants(p_now date default current_date)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_count integer := 0; r record;
begin
  for r in
    select d.id, d.sucursal_id
      from public.saas_demo_solicitudes d
      join public.saas_sucursales s on s.id=d.sucursal_id
     where d.sucursal_id is not null
       and d.demo_hasta is not null
       and d.demo_hasta < p_now
       and d.estado in ('confirmada','aprobada','activa')
       and s.activa = true
  loop
    update public.saas_sucursales
       set activa=false, notas=left(concat_ws(' | ',notas,'Demo expirada automáticamente'),1000)
     where id=r.sucursal_id and activa=true;
    update public.saas_accesos
       set activo=false
     where sucursal_id=r.sucursal_id and activo=true;
    update public.saas_demo_solicitudes
       set estado='vencida', actualizado=now(), motivo='Vencimiento automático de demo'
     where id=r.id;
    perform public.pos_outbox_enqueue(r.sucursal_id,'demo.vencida','demo',r.id,'demo-expirada:'||r.id::text,jsonb_build_object('demo_id',r.id,'sucursal_id',r.sucursal_id));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.pos_expire_demo_restaurants(date) from public, anon, authenticated;
grant execute on function public.pos_expire_demo_restaurants(date) to service_role;
