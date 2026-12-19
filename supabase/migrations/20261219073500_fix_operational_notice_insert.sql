-- Corrección: el tipo de aviso debe persistirse antes del mensaje.
create or replace function public.pos_aviso_operativo_guardar(
  p_station text, p_kind text, p_message text, p_closes_at timestamptz default null, p_block_orders boolean default true
)
returns public.pos_operational_notices
language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
declare v public.pos_operational_notices; v_branch uuid := public.pos_local_de_trabajo();
begin
  if v_branch is null or not public.pos_operational_can_manage(p_station) then
    raise exception 'SIN_PERMISO_AVISO' using errcode='42501';
  end if;
  if p_kind not in ('cierre','sin_insumos','aviso') or length(trim(coalesce(p_message,''))) < 2 then
    raise exception 'AVISO_INVALIDO' using errcode='22023';
  end if;
  update public.pos_operational_notices set active=false
   where sucursal_id=v_branch and station=p_station and active;
  insert into public.pos_operational_notices(sucursal_id,station,kind,message,closes_at,block_orders,created_by)
  values(v_branch,p_station,p_kind,left(trim(p_message),240),p_closes_at,coalesce(p_block_orders,true),auth.uid())
  returning * into v;
  return v;
end;
$$;
