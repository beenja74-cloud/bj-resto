-- El Advisor Center detectó una superficie excesiva de funciones SECURITY DEFINER
-- ejecutables por anon. Se conservan carta pública, demo pública, autoservicio
-- público y POS autenticado por token; se retiran helpers internos y mutaciones
-- administrativas de la API anónima.
begin;

do $$
declare
  r record;
  deny_names text[] := array[
    'carta_puede_editar',
    'carta_theme_asegurar',
    'consumir_inventario',
    'has_role',
    'menu_categories_sucursal_defecto',
    'menu_items_misma_sucursal',
    'menu_items_touch',
    'order_subtotal',
    'orders_misma_sucursal',
    'pos_apply_server_menu_price',
    'pos_authed',
    'pos_can_manage_cash',
    'pos_can_manage_catalog',
    'pos_cash_movement_guard',
    'pos_cash_session_guard',
    'pos_current_role',
    'pos_enforce_order_line_tenant',
    'pos_enforce_order_tenant',
    'pos_enforce_payment_tenant',
    'pos_es_admin_autenticado',
    'pos_exige_mismo_local',
    'pos_has_session',
    'pos_order_line_delete_guard',
    'pos_order_line_guard',
    'pos_order_status_guard',
    'pos_payment_guard',
    'pos_payment_items_fill',
    'pos_payment_session_guard',
    'pos_puede_editar_salon',
    'pos_session',
    'pos_session_can_view',
    'pos_session_can_view_any',
    'pos_session_staff_id',
    'pos_storage_puede_ruta',
    'pos_sucursal_actual',
    'pos_ve_sucursal',
    'registrar_pago',
    'saas_activar_hoy',
    'saas_agregar_dias',
    'saas_alertas_pendientes',
    'saas_aviso_cobro_registrar',
    'saas_cliente_privado_guardar',
    'saas_cobro_crear',
    'saas_cobro_estado',
    'saas_comision_marcar_pagada',
    'saas_comision_registrar',
    'saas_encender',
    'saas_enviar_alerta',
    'saas_es_admin',
    'saas_es_dueno',
    'saas_es_platform_superadmin',
    'saas_es_super',
    'saas_es_superadmin',
    'saas_es_tenant_admin',
    'saas_exige_sucursal',
    'saas_mi_rol',
    'saas_partner_crear',
    'saas_partner_guard',
    'saas_partner_panel',
    'saas_puede_administrar_restaurante',
    'saas_puede_administrar_sucursal',
    'saas_referido_actualizar_estado',
    'saas_trg_sincronizar_desarrollador',
    'saas_usuario_privado_guardar',
    'saas_ve_sucursal',
    'saas_vistas_plan',
    'staff_cerrar_sesiones_al_cambiar_rol',
    'staff_ctx',
    'staff_sucursal_default',
    'staff_views_dentro_del_plan',
    'tenant_rls_can_access'
  ];
begin
  for r in
    select p.oid
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = any(deny_names)
  loop
    execute format('revoke execute on function %s from anon', r.oid::regprocedure);
  end loop;
end $$;

commit;
