-- Métricas de ingreso SaaS y calendario de cobertura por sucursal.
-- Los montos provienen de saas_dias y no se mezclan con ventas POS.

create index if not exists saas_dias_fecha_idx
  on public.saas_dias (fecha);
create index if not exists saas_dias_sucursal_fecha_idx
  on public.saas_dias (sucursal_id, fecha desc);
create index if not exists saas_dias_pago_fecha_idx
  on public.saas_dias (fecha, sucursal_id)
  where origen = 'pago';

create or replace function public.saas_ingresos_resumen(
  p_desde date default (current_date - 29),
  p_hasta date default current_date
)
returns table (
  desde date,
  hasta date,
  ingreso_cobrado bigint,
  dias_pagados bigint,
  sucursales_pagadoras bigint,
  ticket_promedio numeric,
  regalos bigint,
  pruebas bigint,
  sucursales_activas bigint,
  sucursales_vencidas bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_desde date := least(coalesce(p_desde, current_date - 29), coalesce(p_hasta, current_date));
  v_hasta date := greatest(coalesce(p_desde, current_date - 29), coalesce(p_hasta, current_date));
  v_ingreso bigint;
  v_dias bigint;
  v_sucursales bigint;
  v_regalos bigint;
  v_pruebas bigint;
  v_activas bigint;
  v_vencidas bigint;
begin
  if public.saas_mi_rol() is null then
    raise exception 'Sin permiso para consultar métricas SaaS' using errcode = '42501';
  end if;

  select coalesce(sum(d.monto), 0), count(*), count(distinct d.sucursal_id)
    into v_ingreso, v_dias, v_sucursales
    from public.saas_dias d
   where d.fecha between v_desde and v_hasta and d.origen = 'pago';

  select count(*) filter (where d.origen = 'regalo'),
         count(*) filter (where d.origen = 'prueba')
    into v_regalos, v_pruebas
    from public.saas_dias d
   where d.fecha between v_desde and v_hasta;

  select count(*) filter (where s.activa),
         count(*) filter (where s.activa and not exists (
           select 1 from public.saas_dias d
            where d.sucursal_id = s.id and d.fecha >= current_date
         ))
    into v_activas, v_vencidas
    from public.saas_sucursales s;

  return query select v_desde, v_hasta, v_ingreso, v_dias, v_sucursales,
    case when v_sucursales > 0 then round(v_ingreso::numeric / v_sucursales, 2) else 0 end,
    v_regalos, v_pruebas, v_activas, v_vencidas;
end;
$$;

create or replace function public.saas_pagos_calendario(
  p_desde date default (current_date - 29),
  p_hasta date default current_date,
  p_busqueda text default null,
  p_estado text default null,
  p_limite integer default 500
)
returns table (
  sucursal_id uuid,
  restaurante_id uuid,
  restaurante text,
  sucursal text,
  activa boolean,
  archivada boolean,
  precio_dia integer,
  ultimo_dia date,
  dias_restantes integer,
  ultimo_pago date,
  ultimo_pago_monto bigint,
  cobrado_periodo bigint,
  dias_pagados_periodo bigint,
  regalos_periodo bigint,
  pruebas_periodo bigint,
  cobrado_historico bigint,
  estado text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_desde date := least(coalesce(p_desde, current_date - 29), coalesce(p_hasta, current_date));
  v_hasta date := greatest(coalesce(p_desde, current_date - 29), coalesce(p_hasta, current_date));
  v_busqueda text := lower(trim(coalesce(p_busqueda, '')));
begin
  if public.saas_mi_rol() is null then
    raise exception 'Sin permiso para consultar calendario SaaS' using errcode = '42501';
  end if;

  return query
  with base as (
    select
      s.id as sid, s.restaurante_id as rid, r.nombre as rnombre, s.nombre as snombre,
      s.activa, coalesce(s.archivada, false) as archivada, s.precio_dia,
      max(d.fecha) as ultimo_dia,
      greatest(max(d.fecha) - current_date, 0)::integer as dias_restantes,
      max(d.fecha) filter (where d.origen = 'pago' and d.fecha <= v_hasta) as ultimo_pago,
      (array_agg(d.monto order by d.fecha desc) filter (where d.origen = 'pago' and d.fecha <= v_hasta))[1]::bigint as ultimo_pago_monto,
      coalesce(sum(d.monto) filter (where d.origen = 'pago' and d.fecha between v_desde and v_hasta), 0)::bigint as cobrado_periodo,
      count(d.id) filter (where d.origen = 'pago' and d.fecha between v_desde and v_hasta)::bigint as dias_pagados_periodo,
      count(d.id) filter (where d.origen = 'regalo' and d.fecha between v_desde and v_hasta)::bigint as regalos_periodo,
      count(d.id) filter (where d.origen = 'prueba' and d.fecha between v_desde and v_hasta)::bigint as pruebas_periodo,
      coalesce(sum(d.monto) filter (where d.origen = 'pago'), 0)::bigint as cobrado_historico
    from public.saas_sucursales s
    join public.saas_restaurantes r on r.id = s.restaurante_id
    left join public.saas_dias d on d.sucursal_id = s.id
    group by s.id, s.restaurante_id, r.nombre, s.nombre, s.activa, s.archivada, s.precio_dia
  ), estados as (
    select b.*,
      case
        when b.archivada then 'archivada'
        when b.ultimo_dia is null then 'sin_pago'
        when b.ultimo_dia < current_date then 'vencida'
        when b.ultimo_dia <= current_date + 7 then 'vence_pronto'
        else 'al_dia'
      end as estado_calculado
    from base b
  )
  select e.sid, e.rid, e.rnombre, e.snombre, e.activa, e.archivada, e.precio_dia,
    e.ultimo_dia, e.dias_restantes, e.ultimo_pago, e.ultimo_pago_monto,
    e.cobrado_periodo, e.dias_pagados_periodo, e.regalos_periodo, e.pruebas_periodo,
    e.cobrado_historico, e.estado_calculado
  from estados e
  where (v_busqueda = '' or lower(e.rnombre || ' ' || e.snombre) like '%' || v_busqueda || '%')
    and (p_estado is null or p_estado = '' or e.estado_calculado = p_estado)
  order by case e.estado_calculado when 'vencida' then 1 when 'vence_pronto' then 2 when 'sin_pago' then 3 else 4 end,
           e.ultimo_dia nulls first, e.rnombre, e.snombre
  limit greatest(1, least(coalesce(p_limite, 500), 1000));
end;
$$;

create or replace function public.saas_pagos_historial(
  p_sucursal uuid,
  p_desde date default null,
  p_hasta date default null,
  p_limite integer default 200
)
returns table (
  id uuid,
  fecha date,
  origen text,
  monto integer,
  nota text,
  creado timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.saas_mi_rol() is null then
    raise exception 'Sin permiso para consultar historial SaaS' using errcode = '42501';
  end if;
  return query
    select d.id, d.fecha, d.origen, d.monto, d.nota, d.creado
      from public.saas_dias d
     where d.sucursal_id = p_sucursal
       and (p_desde is null or d.fecha >= p_desde)
       and (p_hasta is null or d.fecha <= p_hasta)
     order by d.fecha desc, d.creado desc
     limit greatest(1, least(coalesce(p_limite, 200), 1000));
end;
$$;

revoke all on function public.saas_ingresos_resumen(date,date) from public;
revoke all on function public.saas_pagos_calendario(date,date,text,text,integer) from public;
revoke all on function public.saas_pagos_historial(uuid,date,date,integer) from public;
grant execute on function public.saas_ingresos_resumen(date,date) to authenticated;
grant execute on function public.saas_pagos_calendario(date,date,text,text,integer) to authenticated;
grant execute on function public.saas_pagos_historial(uuid,date,date,integer) to authenticated;
