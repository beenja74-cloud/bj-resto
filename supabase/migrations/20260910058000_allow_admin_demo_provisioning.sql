-- 113 · Provisioning cross-tenant controlado para equipo del servicio
begin;

create or replace function public.pos_exige_mismo_local()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_actual uuid := public.pos_local_de_trabajo();
begin
  if new.sucursal_id is null then
    new.sucursal_id := v_actual;
  end if;

  -- El equipo del servicio necesita crear y preparar filas de una sucursal
  -- recién provisionada antes de que exista un contexto de navegador para ella.
  -- Los usuarios de operación no pasan esta excepción.
  if public.saas_es_admin() or public.saas_es_desarrollador() then
    return new;
  end if;

  if v_actual is null then
    return new;
  end if;

  if new.sucursal_id is distinct from v_actual
     and not public.pos_ve_sucursal(new.sucursal_id) then
    raise exception 'AISLAMIENTO: esta fila pertenece a otro local (%).', new.sucursal_id
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and old.sucursal_id is not null
     and new.sucursal_id is distinct from old.sucursal_id then
    raise exception 'AISLAMIENTO: no se puede mover una fila de un local a otro.'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;

commit;
