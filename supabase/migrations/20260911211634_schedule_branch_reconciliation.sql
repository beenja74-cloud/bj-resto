-- Reconciliación horaria de todas las sucursales activas.
create or replace function public.pos_reconcile_active_branches()
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare r record; v_count integer := 0; v_result jsonb;
begin
  for r in select id from public.saas_sucursales where activa=true and archivada=false limit 10000 loop
    v_result := public.pos_reconcile_branch(r.id);
    if coalesce((v_result->>'orders_without_branch')::integer,0) > 0
       or coalesce((v_result->>'lines_without_branch')::integer,0) > 0
       or coalesce((v_result->>'tickets_without_branch')::integer,0) > 0
       or coalesce((v_result->>'payments_without_branch')::integer,0) > 0 then
      v_count := v_count + 1;
      perform public.pos_outbox_enqueue(r.id,'integridad.alerta','sucursal',r.id,'reconcile:'||r.id::text||':'||to_char(now(),'YYYY-MM-DD-HH24'),v_result);
    end if;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.pos_reconcile_active_branches() from public, anon, authenticated;
grant execute on function public.pos_reconcile_active_branches() to service_role;
select cron.schedule('bjresto-reconcile-branches','0 * * * *',$$select public.pos_reconcile_active_branches();$$)
where not exists (select 1 from cron.job where jobname='bjresto-reconcile-branches');
