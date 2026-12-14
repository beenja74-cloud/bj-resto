-- Finanzas es siempre de la sucursal activa del tenant.
-- Se conserva `finanzas` como alias legado de lectura para no romper sesiones
-- antiguas, pero la semántica vigente es `finanzas_sucursal`.
begin;

create or replace function public.pos_session_can_view(p_view text)
returns boolean
language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  v record;
  v_view text := case when p_view = 'finanzas' then 'finanzas_sucursal' else p_view end;
begin
  select * into v from public.pos_try_session(public.pos_request_token());
  if found then
    if v.role = 'admin' then return true; end if;
    if v_view = any(coalesce(v.views, '{}')) then return true; end if;
    if v_view = 'finanzas_sucursal' and 'finanzas' = any(coalesce(v.views, '{}')) then return true; end if;
  end if;
  if auth.uid() is not null and public.has_role(auth.uid(), 'admin') then return true; end if;
  return false;
end;
$$;

create or replace view public.v_finance_daily as
select
  ((p.created_at at time zone 'America/Santiago'))::date as dia,
  count(*) as cobros,
  coalesce(sum(p.amount), 0) as ventas,
  coalesce(sum(p.tip), 0) as propinas,
  coalesce(sum(p.discount), 0) as descuentos,
  coalesce(sum(p.guests), 0) as comensales,
  coalesce(sum(p.amount) filter (where p.method = 'efectivo'), 0) as efectivo,
  coalesce(sum(p.amount) filter (where p.method = 'tarjeta'), 0) as tarjeta,
  coalesce(sum(p.amount) filter (where p.method = 'transferencia'), 0) as transferencia
from public.payments p
where p.voided_at is null
  and p.sucursal_id = public.pos_sucursal_actual()
  and public.pos_session_can_view_any(array['finanzas_sucursal','finanzas','admin'])
group by 1
order by 1 desc;

create or replace view public.v_finance_products as
select
  it->>'name' as producto,
  (p.created_at at time zone 'America/Santiago')::date as dia,
  sum(coalesce((it->>'qty')::numeric, 0)) as unidades,
  sum(coalesce((it->>'total')::numeric, 0)) as venta,
  sum(coalesce((it->>'cost')::numeric, coalesce(mi.cost, 0)) * coalesce((it->>'qty')::numeric, 0)) as costo,
  sum(coalesce((it->>'total')::numeric, 0)) - sum(coalesce((it->>'cost')::numeric, coalesce(mi.cost, 0)) * coalesce((it->>'qty')::numeric, 0)) as margen
from public.payments p
cross join lateral jsonb_array_elements(coalesce(p.items, '[]'::jsonb)) as it
left join public.menu_items mi on mi.name = it->>'name'
where p.voided_at is null
  and p.sucursal_id = public.pos_sucursal_actual()
  and public.pos_session_can_view_any(array['finanzas_sucursal','finanzas','admin'])
group by it->>'name', ((p.created_at at time zone 'America/Santiago'))::date;

create or replace view public.v_finance_tables as
select
  p.table_code as mesa,
  p.waiter_name as garzon,
  (p.created_at at time zone 'America/Santiago')::date as dia,
  count(distinct p.id) as cobros,
  max(p.guests) as comensales,
  sum(coalesce((it->>'total')::numeric, 0)) as venta,
  sum(coalesce((it->>'cost')::numeric, coalesce(mi.cost, 0)) * coalesce((it->>'qty')::numeric, 0)) as costo
from public.payments p
cross join lateral jsonb_array_elements(coalesce(p.items, '[]'::jsonb)) as it
left join public.menu_items mi on mi.name = it->>'name'
where p.voided_at is null
  and p.sucursal_id = public.pos_sucursal_actual()
  and public.pos_session_can_view_any(array['finanzas_sucursal','finanzas','admin'])
group by p.table_code, p.waiter_name, ((p.created_at at time zone 'America/Santiago'))::date;

create or replace view public.v_finance_waiters as
select
  coalesce(p.waiter_name, 'Sin asignar') as garzon,
  (p.created_at at time zone 'America/Santiago')::date as dia,
  count(distinct p.id) as cobros,
  sum(coalesce((it->>'total')::numeric, 0)) as venta,
  sum(coalesce((it->>'cost')::numeric, coalesce(mi.cost, 0)) * coalesce((it->>'qty')::numeric, 0)) as costo
from public.payments p
cross join lateral jsonb_array_elements(coalesce(p.items, '[]'::jsonb)) as it
left join public.menu_items mi on mi.name = it->>'name'
where p.voided_at is null
  and p.sucursal_id = public.pos_sucursal_actual()
  and public.pos_session_can_view_any(array['finanzas_sucursal','finanzas','admin'])
group by coalesce(p.waiter_name, 'Sin asignar'), ((p.created_at at time zone 'America/Santiago'))::date;

alter view public.v_finance_daily set (security_invoker = true);
alter view public.v_finance_products set (security_invoker = true);
alter view public.v_finance_tables set (security_invoker = true);
alter view public.v_finance_waiters set (security_invoker = true);

comment on view public.v_finance_daily is 'Métricas sólo de la sucursal activa; requiere finanzas_sucursal/admin.';
comment on view public.v_finance_products is 'Márgenes sólo de la sucursal activa; requiere finanzas_sucursal/admin.';
comment on view public.v_finance_tables is 'Ventas por mesa sólo de la sucursal activa; requiere finanzas_sucursal/admin.';
comment on view public.v_finance_waiters is 'Ventas por garzón sólo de la sucursal activa; requiere finanzas_sucursal/admin.';

commit;
