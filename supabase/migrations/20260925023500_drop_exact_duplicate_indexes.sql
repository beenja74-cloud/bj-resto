-- Elimina sólo índices no únicos duplicados exactamente por definición.
-- Se conservan los índices con nombre canónico de la aplicación.
-- Ninguno de los índices listados es primario ni respalda una constraint.
drop index if exists public."advisor_fk_autoservicio_decisiones_autoservicio_decisiones_s";
drop index if exists public."advisor_fk_cash_movements_cash_movements_session_id_fkey";
drop index if exists public."advisor_fk_cash_movements_cash_movements_sucursal_id_fkey";
drop index if exists public."advisor_fk_cash_sessions_cash_sessions_sucursal_id_fkey";
drop index if exists public."advisor_fk_finance_settings_finance_settings_sucursal_id_fke";
drop index if exists public."advisor_fk_order_line_removals_order_line_removals_order_id_";
drop index if exists public."advisor_fk_order_line_removals_order_line_removals_sucursal_";
drop index if exists public."advisor_fk_payment_intents_payment_intents_sucursal_id_fkey";
drop index if exists public.payment_intents_external_idx;
drop index if exists public."advisor_fk_payments_payments_sucursal_id_fkey";
drop index if exists public."advisor_fk_pos_branch_job_locks_pos_branch_job_locks_sucursa";
drop index if exists public."advisor_fk_pos_cliente_visitas_pos_cliente_visitas_sucursal_";
drop index if exists public."advisor_fk_pos_clientes_pos_clientes_recomendado_por_fkey";
drop index if exists public."advisor_fk_pos_clientes_pos_clientes_sucursal_id_fkey";
drop index if exists public."advisor_fk_pos_cupones_pos_cupones_sucursal_id_fkey";
drop index if exists public."advisor_fk_print_jobs_print_jobs_profile_id_fkey";
drop index if exists public."advisor_fk_print_jobs_print_jobs_sucursal_id_fkey";
drop index if exists public."advisor_fk_printer_profiles_printer_profiles_sucursal_id_fke";
drop index if exists public."advisor_fk_restaurant_tables_restaurant_tables_section_id_fk";
drop index if exists public."advisor_fk_restaurant_tables_restaurant_tables_sucursal_id_f";
drop index if exists public."advisor_fk_restaurant_tables_restaurant_tables_waiter_id_fke";
drop index if exists public."advisor_fk_saas_accesos_saas_accesos_sucursal_id_fkey";
drop index if exists public."advisor_fk_saas_alertas_saas_alertas_sucursal_id_fkey";
drop index if exists public."advisor_fk_saas_equipo_sucursales_saas_equipo_sucursales_suc";
drop index if exists public."advisor_fk_saas_sucursales_saas_sucursales_restaurante_id_fk";
drop index if exists public."advisor_fk_saas_usuario_sucursal_saas_usuario_sucursal_sucur";
drop index if exists public."advisor_fk_sections_sections_sucursal_id_fkey";
drop index if exists public."advisor_fk_shift_handovers_shift_handovers_session_id_fkey";
drop index if exists public."advisor_fk_shift_handovers_shift_handovers_sucursal_id_fkey";
drop index if exists public."advisor_fk_staff_staff_sucursal_id_fkey";
drop index if exists public."advisor_fk_staff_sessions_staff_sessions_staff_id_fkey";
drop index if exists public."advisor_fk_table_locks_table_locks_sucursal_id_fkey";
drop index if exists public."advisor_fk_tenant_repair_quarantine_tenant_repair_quarantine";
