-- Jobs seguros: reconciliación de integridad y limpieza acotada de outbox.

create or replace function public.pos_reconcile_branch(p_sucursal_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_result jsonb;
begin
  select jsonb_build_object(
    'sucursal_id',p_sucursal_id,
    'orders_without_branch', (select count(*) from public.orders where id is not null and sucursal_id=p_sucursal_id and (table_id is not null and not exists (select 1 from public.restaurant_tables t where t.id=orders.table_id and t.sucursal_id=p_sucursal_id))),
    'lines_without_branch', (select count(*) from public.order_lines l join public.orders o on o.id=l.order_id where l.sucursal_id=p_sucursal_id and o.sucursal_id<>p_sucursal_id),
    'tickets_without_branch', (select count(*) from public.kitchen_tickets k join public.orders o on o.id=k.order_id where k.sucursal_id=p_sucursal_id and o.sucursal_id<>p_sucursal_id),
    'payments_without_branch', (select count(*) from public.payments p join public.orders o on o.id=p.order_id where p.sucursal_id=p_sucursal_id and o.sucursal_id<>p_sucursal_id),
    'open_cash_sessions', (select count(*) from public.cash_sessions where sucursal_id=p_sucursal_id and status='abierta'),
    'pending_outbox', (select count(*) from public.pos_command_outbox where sucursal_id=p_sucursal_id and status in ('pendiente','procesando'))
  ) into v_result;
  return v_result;
end;
$$;

create or replace function public.pos_cleanup_outbox(p_keep_days integer default 30)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_count integer;
begin
  delete from public.pos_command_outbox
   where status='completado'
     and processed_at < now() - make_interval(days => greatest(7,least(coalesce(p_keep_days,30),365)));
  get diagnostics v_count = row_count;
  delete from public.pos_branch_job_locks where locked_until < now() - interval '1 day';
  return v_count;
end;
$$;

revoke all on function public.pos_reconcile_branch(uuid) from public, anon, authenticated;
revoke all on function public.pos_cleanup_outbox(integer) from public, anon, authenticated;
grant execute on function public.pos_reconcile_branch(uuid) to service_role;
grant execute on function public.pos_cleanup_outbox(integer) to service_role;
