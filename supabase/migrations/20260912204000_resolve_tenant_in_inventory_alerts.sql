begin;

create or replace function public.inventory_assert_sucursal_access(
  p_sucursal uuid,
  p_operation text
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_current_sucursal uuid;
  v_current_tenant uuid;
  v_target_tenant uuid;
  v_alert_id uuid;
begin
  v_current_sucursal := public.pos_sucursal_actual();

  select s.restaurante_id
    into v_current_tenant
  from public.saas_sucursales s
  where s.id = v_current_sucursal;

  select s.restaurante_id
    into v_target_tenant
  from public.saas_sucursales s
  where s.id = p_sucursal;

  if p_sucursal is null
     or not public.pos_pertenece_a_sucursal(p_sucursal)
  then
    v_alert_id := public.security_alert_emit(
      v_current_tenant,
      v_current_sucursal,
      'unauthorized_access',
      'critical',
      'Intento de acceso entre sucursales',
      'Una operación de inventario intentó utilizar una sucursal fuera del contexto autorizado.',
      'cross-branch-inventory:'
        || coalesce(v_current_sucursal::text, 'unknown')
        || ':'
        || coalesce(p_sucursal::text, 'unknown')
        || ':'
        || coalesce(p_operation, 'unknown'),
      jsonb_build_object(
        'operation', coalesce(p_operation, 'unknown'),
        'current_sucursal_id', v_current_sucursal,
        'current_tenant_id', v_current_tenant,
        'target_sucursal_id', p_sucursal,
        'target_tenant_id', v_target_tenant,
        'cross_tenant', (
          v_current_tenant is not null
          and v_target_tenant is not null
          and v_current_tenant <> v_target_tenant
        )
      )
    );

    raise exception 'SUCURSAL_NO_AUTORIZADA'
      using errcode = '42501';
  end if;

  if not public.pos_session_can_view('inventario') then
    raise exception 'Sin permiso de inventario'
      using errcode = '42501';
  end if;

  if v_current_tenant is null then
    raise exception 'TENANT_NO_RESUELTO'
      using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.inventory_assert_sucursal_access(uuid, text) from public;
grant execute on function public.inventory_assert_sucursal_access(uuid, text) to anon, authenticated;

commit;
