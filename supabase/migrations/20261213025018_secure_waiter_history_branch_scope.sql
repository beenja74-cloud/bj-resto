begin;

-- Las lecturas de propinas no deben confiar en x-pos-sucursal. Para sesiones
-- operativas la sucursal canónica es la del empleado ligado al token.
create or replace function public.staff_stats(
  p_days integer default 15,
  p_token text default null
)
returns table(
  waiter_id uuid,
  name text,
  mesas bigint,
  ventas numeric,
  propinas numeric,
  comensales bigint,
  ticket_promedio numeric,
  minutos_promedio numeric,
  minutos_minimo integer,
  minutos_maximo integer,
  propina_porcentaje numeric
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_actor record;
  v_staff_sucursal uuid;
  v_sucursal uuid;
  v_days integer := greatest(1, least(coalesce(p_days, 15), 120));
begin
  select * into v_actor
    from public.pos_actor(coalesce(p_token, public.pos_request_token()));

  select s.sucursal_id into v_staff_sucursal
    from public.staff s
   where s.id = v_actor.staff_id;

  -- Un admin autenticado de plataforma puede no existir en staff; en ese caso
  -- conserva la sucursal seleccionada por el flujo administrativo.
  v_sucursal := coalesce(v_staff_sucursal, public.pos_sucursal_actual());
  if v_sucursal is null then
    raise exception 'SUCURSAL_NO_RESUELTA' using errcode = '42501';
  end if;

  return query
  with base as (
    select
      p.waiter_id,
      coalesce(s.name, p.waiter_name, 'Garzón') as waiter_name,
      coalesce(p.amount, 0)::numeric as amount,
      coalesce(p.tip, 0)::numeric as tip,
      coalesce(p.guests, 0)::bigint as guests,
      p.service_minutes
    from public.payments p
    left join public.staff s on s.id = p.waiter_id and s.sucursal_id = v_sucursal
    where p.sucursal_id = v_sucursal
      and p.waiter_id is not null
      and p.voided_at is null
      and p.created_at >= now() - (v_days || ' days')::interval
      and (v_actor.role = 'admin' or p.waiter_id = v_actor.staff_id)
  )
  select
    b.waiter_id,
    min(b.waiter_name),
    count(*)::bigint,
    sum(b.amount),
    sum(b.tip),
    sum(b.guests),
    round(sum(b.amount) / nullif(count(*), 0)),
    round(avg(b.service_minutes) filter (where b.service_minutes > 0)),
    min(b.service_minutes) filter (where b.service_minutes > 0),
    max(b.service_minutes) filter (where b.service_minutes > 0),
    round((sum(b.tip) * 100.0) / nullif(sum(b.amount), 0), 1)
  from base b
  group by b.waiter_id
  order by sum(b.tip) desc;
end;
$$;

create or replace function public.staff_history(
  p_days integer default 15,
  p_token text default null
)
returns setof public.payments
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_actor record;
  v_staff_sucursal uuid;
  v_sucursal uuid;
  v_days integer := greatest(1, least(coalesce(p_days, 15), 120));
begin
  select * into v_actor
    from public.pos_actor(coalesce(p_token, public.pos_request_token()));

  select s.sucursal_id into v_staff_sucursal
    from public.staff s
   where s.id = v_actor.staff_id;
  v_sucursal := coalesce(v_staff_sucursal, public.pos_sucursal_actual());
  if v_sucursal is null then
    raise exception 'SUCURSAL_NO_RESUELTA' using errcode = '42501';
  end if;

  return query
  select p.*
    from public.payments p
   where p.sucursal_id = v_sucursal
     and p.voided_at is null
     and p.created_at >= now() - (v_days || ' days')::interval
     and (
       v_actor.role = 'admin'
       or p.waiter_id = v_actor.staff_id
       or p.cashier_id = v_actor.staff_id
     )
   order by p.created_at desc;
end;
$$;

revoke all on function public.staff_stats(integer, text) from public;
grant execute on function public.staff_stats(integer, text) to anon, authenticated;
revoke all on function public.staff_history(integer, text) from public;
grant execute on function public.staff_history(integer, text) to anon, authenticated;

commit;
