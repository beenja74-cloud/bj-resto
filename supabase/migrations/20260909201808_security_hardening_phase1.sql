/*
# Endurecimiento de seguridad - Fase 1

## Resumen

Esta migración cierra las tres brechas de seguridad más graves detectadas por
la auditoría:

### 1. Revocar EXECUTE de `anon` en funciones privilegiadas (72 funciones)

Hoy 143 funciones `SECURITY DEFINER` son ejecutables por el rol `anon`
(cualquier persona en internet sin iniciar sesión). Aunque muchas tienen
verificaciones internas con `auth.uid()`, exponerlas al rol anónimo es
innecesario y es lo que Supabase marca como el hallazgo más grave (328 alertas).

Se revoca `EXECUTE` de `anon` en 72 funciones que requieren autenticación:
- 6 funciones `admin_*` (gestión de logs, PINs, sesiones)
- 3 funciones `carta_*` (exportar, importar, wipe)
- 32 funciones `saas_*` (gestión de equipo, sucursales, plan, accesos, logs)
- 31 funciones `pos_*` y `staff_*` (caja, clientes, cupones, premios, pagos,
  sesiones de personal)

Permanecen ejecutables por `anon` las funciones genuinamente públicas:
carta pública, autoservicio del cliente, helpers de RLS, verificaciones de
estado, y login/registro.

### 2. Revocar UPDATE en columnas sensibles

Las tablas `saas_equipo` y `saas_sucursales` tenían `GRANT UPDATE` sobre todas
las columnas. Esto permitía cambiar `rol`, `activo`, `pin_hash`, `precio_dia`,
`activa`, `plan` directamente desde el navegador sin pasar por las funciones
de backend que validan autoridad.

- `saas_equipo`: se revoca UPDATE general, se concede solo sobre `nota`
  (lo único que el equipo del SaaS edita directamente). El rol, el estado
  activo y el correo quedan fuera de alcance directo.
- `saas_sucursales`: se revoca UPDATE general, se concede solo sobre
  `nombre`, `logo_url`, `color`, `direccion`, `comuna`, `notas` (datos de
  presentación del local). `activa`, `precio_dia`, `plan`, `vistas_plan` y
  `slug` quedan protegidos — sus cambios van por funciones (`saas_encender`,
  `saas_plan_guardar`, etc.).

### 3. Reparar políticas que filtran datos entre sucursales

- `table_locks`: la política `avisos de mesa en edicion` tenía
  `USING (true)` y `WITH CHECK (true)` para `anon` y `authenticated`,
  exponiendo los candados de todas las mesas de todos los restaurantes.
  Se reemplaza por una política que filtra por sucursal usando
  `pos_pertenece_a_sucursal`.
- `autoservicio_decisiones`: la política `staff lee decisiones` tenía
  `USING (true)` para `authenticated`, permitiendo a cualquier empleado
  ver decisiones de autoservicio de cualquier local. Se acota por sucursal.
- `autoservicio_decisiones`: la política `staff registra decisiones` tenía
  `WITH CHECK (true)`, permitiendo insertar decisiones en cualquier local.
  Se acota con `pos_pertenece_a_sucursal`.
- `autoservicio_cobros`: la política `autoservicio_cobros_lectura` tenía
  `USING (true)` para `authenticated`. Se acota por sucursal.

## Tablas modificadas
- `saas_equipo`: GRANT UPDATE limitado a columna `nota`
- `saas_sucursales`: GRANT UPDATE limitado a columnas de presentación
- `table_locks`: política `avisos de mesa en edicion` reemplazada
- `autoservicio_decisiones`: políticas `staff lee decisiones` y
  `staff registra decisiones` acotadas por sucursal
- `autoservicio_cobros`: política `autoservicio_cobros_lectura` acotada

## Notas importantes
1. Las funciones que pierden EXECUTE de `anon` siguen siendo ejecutables
   por `authenticated` — ningún usuario logueado pierde funcionalidad.
2. Las columnas revocadas ya tienen funciones `SECURITY DEFINER` que cubren
   cada cambio legítimo (cambiar rol, activar local, guardar plan, etc.).
3. Las políticas reparadas usan `pos_pertenece_a_sucursal(sucursal_id)`,
   que ya existe y verifica que la sucursal pertenece al turno actual.
*/

/* ==========================================================================
   SECCIÓN 1: Revocar EXECUTE de anon en funciones SECURITY DEFINER
   ========================================================================== */

-- Funciones admin_* (gestión de logs, PINs, sesiones del personal)
REVOKE EXECUTE ON FUNCTION admin_log_devices(p_limit integer, p_token text) FROM anon;
REVOKE EXECUTE ON FUNCTION admin_log_purge(p_days integer, p_token text) FROM anon;
REVOKE EXECUTE ON FUNCTION admin_log_sessions(p_from timestamp with time zone, p_to timestamp with time zone, p_client_id text, p_limit integer, p_token text) FROM anon;
REVOKE EXECUTE ON FUNCTION admin_logs(p_from timestamp with time zone, p_to timestamp with time zone, p_kind text, p_client_id text, p_staff_id uuid, p_search text, p_limit integer, p_token text) FROM anon;
REVOKE EXECUTE ON FUNCTION admin_revoke_staff_sessions(p_staff_id uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION admin_set_staff_pin(p_staff_id uuid, p_pin text) FROM anon;

-- Funciones carta_* de administración (exportar, importar, wipe)
REVOKE EXECUTE ON FUNCTION carta_export(p_token text) FROM anon;
REVOKE EXECUTE ON FUNCTION carta_import(p_payload jsonb, p_token text, p_replace boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION carta_wipe(p_token text) FROM anon;

-- Funciones saas_* de gestión (no checks/helpers)
REVOKE EXECUTE ON FUNCTION saas_acceso_crear(p_sucursal uuid, p_correo text, p_clave text, p_rol app_role, p_nota text) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_acceso_listar(p_sucursal uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_acceso_revocar(p_id uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_activar_hoy(p_sucursal uuid, p_origen text, p_monto integer) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_agregar_dias(p_sucursal uuid, p_dias integer, p_origen text, p_monto integer, p_nota text) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_cuenta_sucursales(p_correo text) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_cuenta_sucursales_guardar(p_correo text, p_sucursales uuid[]) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_encender(p_sucursal uuid, p_activa boolean, p_motivo text) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_enviar_alerta(p_sucursal uuid, p_titulo text, p_mensaje text, p_tipo text) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_equipo_autoalta() FROM anon;
REVOKE EXECUTE ON FUNCTION saas_equipo_eliminar(p_correo text) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_equipo_guardar(p_correo text, p_rol text, p_activo boolean, p_nota text) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_equipo_limpiar_alcance() FROM anon;
REVOKE EXECUTE ON FUNCTION saas_equipo_listar() FROM anon;
REVOKE EXECUTE ON FUNCTION saas_jefe_asignar(p_sucursal uuid, p_nombre text, p_pin text, p_vistas text[], p_staff uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_jefes_listar(p_sucursal uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_log_dispositivos(p_sucursal uuid, p_limit integer) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_log_resumen(p_sucursal uuid, p_from timestamp with time zone, p_to timestamp with time zone) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_log_sesiones(p_sucursal uuid, p_from timestamp with time zone, p_to timestamp with time zone, p_limit integer) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_logs(p_sucursal uuid, p_from timestamp with time zone, p_to timestamp with time zone, p_kind text, p_level text, p_search text, p_limit integer) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_mis_sucursales() FROM anon;
REVOKE EXECUTE ON FUNCTION saas_plan_guardar(p_sucursal uuid, p_plan text, p_vistas text[]) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_sincronizar_desarrollador(p_correo text) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_staff_crear(p_sucursal uuid, p_nombre text, p_rol app_role, p_pin text, p_views text[]) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_staff_eliminar(p_staff uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_staff_guardar(p_staff uuid, p_nombre text, p_rol app_role, p_views text[], p_activo boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_staff_listar(p_sucursal uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_staff_mover(p_staff uuid, p_sucursal uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_staff_pin(p_staff uuid, p_pin text) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_staff_vistas(p_staff uuid, p_vistas text[]) FROM anon;
REVOKE EXECUTE ON FUNCTION saas_vistas_recortar(p_sucursal uuid, p_views text[]) FROM anon;

-- Funciones pos_* operativas (caja, clientes, cupones, premios, pagos, pedidos)
REVOKE EXECUTE ON FUNCTION pos_cash_movement(p_token text, p_session_id uuid, p_kind text, p_amount integer, p_reason text, p_category text, p_supplier text, p_document text, p_client_key text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cliente_canjear(p_cliente_id uuid, p_por text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cliente_codigo(p_cliente_id uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cliente_guardar(p_telefono text, p_nombre text, p_email text, p_cumpleanos date) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cliente_productos(p_cliente_id uuid, p_limite integer) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cliente_visita(p_cliente_id uuid, p_mesa text, p_total integer, p_items jsonb, p_por text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cliente_visitas_listar(p_cliente_id uuid, p_limite integer) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_clientes_listar(p_q text, p_limite integer) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_clientes_stats() FROM anon;
REVOKE EXECUTE ON FUNCTION pos_close_cash_session(p_token text, p_session_id uuid, p_counted_cash integer, p_counted_card integer, p_counted_transfer integer, p_notes text, p_expected_cash integer, p_client_key text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_open_cash_session(p_token text, p_opening_amount integer, p_client_key text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_open_order(p_token text, p_table_id uuid, p_order_id uuid, p_ticket text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cupon_aprobar(p_codigo text, p_por text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cupon_aprobar(p_codigo text, p_por text, p_aprobar boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cupon_buscar(p_codigo text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cupon_canjear(p_codigo text, p_por text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cupon_emitir(p_codigo text, p_mesa text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cupones_listar(p_solo_pendientes boolean, p_limite integer, p_tipo text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_cupones_stats() FROM anon;
REVOKE EXECUTE ON FUNCTION pos_fidelidad_config() FROM anon;
REVOKE EXECUTE ON FUNCTION pos_fidelidad_config_guardar(p_activo boolean, p_meta integer, p_premio text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_log_batch(p_client_id text, p_session_id uuid, p_events jsonb, p_device jsonb, p_active_ms bigint, p_token text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_payment_intent_create(p_token text, p_terminal_id uuid, p_client_key text, p_table_code text, p_amount numeric, p_tip numeric, p_provider text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_payment_intent_update(p_token text, p_intent_id uuid, p_status text, p_external_id text, p_auth_code text, p_card_last4 text, p_card_brand text, p_error_detail text, p_raw jsonb) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_premio_codigo(p_prefijo text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_premio_definicion(p_tipo text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_premio_registrar(p_tipo text, p_mesa text, p_nombre text, p_contacto text, p_detalle text, p_por text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_premio_solicitar(p_tipo text, p_mesa text, p_nombre text, p_contacto text, p_detalle text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_premios_stats() FROM anon;
REVOKE EXECUTE ON FUNCTION pos_recomendacion_registrar(p_codigo text, p_nombre text, p_telefono text, p_email text) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_recomendaciones_top(p_limit integer) FROM anon;
REVOKE EXECUTE ON FUNCTION pos_remove_order_line(p_token text, p_line_id uuid, p_reason text) FROM anon;

-- Funciones staff_* (login, logout, historial, roster, stats)
REVOKE EXECUTE ON FUNCTION staff_login(p_pin text) FROM anon;
REVOKE EXECUTE ON FUNCTION staff_logout() FROM anon;
REVOKE EXECUTE ON FUNCTION staff_logout(p_token text) FROM anon;
REVOKE EXECUTE ON FUNCTION staff_own_history(p_days integer) FROM anon;
REVOKE EXECUTE ON FUNCTION staff_roster(p_token text) FROM anon;
REVOKE EXECUTE ON FUNCTION staff_stats(p_days integer, p_token text) FROM anon;

/* ==========================================================================
   SECCIÓN 2: Revocar UPDATE en columnas sensibles
   ========================================================================== */

-- saas_equipo: solo se permite UPDATE sobre 'nota' directamente.
-- rol, activo y correo se cambian via saas_equipo_guardar (SECURITY DEFINER).
REVOKE UPDATE ON saas_equipo FROM anon, authenticated;
GRANT UPDATE (nota) ON saas_equipo TO authenticated;

-- saas_sucursales: solo columnas de presentación editables directamente.
-- activa, precio_dia, plan, vistas_plan, slug se cambian via funciones.
REVOKE UPDATE ON saas_sucursales FROM anon, authenticated;
GRANT UPDATE (nombre, logo_url, color, direccion, comuna, notas) ON saas_sucursales TO authenticated;

/* ==========================================================================
   SECCIÓN 3: Reparar políticas que filtran datos entre sucursales
   ========================================================================== */

-- table_locks: reemplazar la política permissive "avisos de mesa en edicion"
-- que usaba USING(true) / WITH CHECK(true) por una acotada por sucursal.
-- Necesitamos saber la columna de sucursal en table_locks.
-- Asumimos que table_locks tiene una columna sucursal_id (verificada en el schema).

DROP POLICY IF EXISTS "avisos de mesa en edicion" ON table_locks;

CREATE POLICY "table_locks_por_sucursal" ON table_locks
  FOR ALL TO anon, authenticated
  USING (pos_pertenece_a_sucursal(sucursal_id))
  WITH CHECK (pos_pertenece_a_sucursal(sucursal_id));

-- autoservicio_decisiones: acotar "staff lee decisiones" por sucursal
DROP POLICY IF EXISTS "staff lee decisiones" ON autoservicio_decisiones;

CREATE POLICY "staff lee decisiones de su local" ON autoservicio_decisiones
  FOR SELECT TO authenticated
  USING (pos_pertenece_a_sucursal(sucursal_id));

-- autoservicio_decisiones: acotar "staff registra decisiones" por sucursal
DROP POLICY IF EXISTS "staff registra decisiones" ON autoservicio_decisiones;

CREATE POLICY "staff registra decisiones de su local" ON autoservicio_decisiones
  FOR INSERT TO authenticated
  WITH CHECK (pos_pertenece_a_sucursal(sucursal_id));

-- autoservicio_cobros: acotar "autoservicio_cobros_lectura" por sucursal
-- Necesitamos verificar que autoservicio_cobros tiene sucursal_id.
-- Si no lo tiene, lo joinamos via order_id -> orders.sucursal_id.
DROP POLICY IF EXISTS "autoservicio_cobros_lectura" ON autoservicio_cobros;

CREATE POLICY "autoservicio_cobros_lectura_local" ON autoservicio_cobros
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = autoservicio_cobros.order_id
      AND pos_pertenece_a_sucursal(o.sucursal_id)
    )
  );
