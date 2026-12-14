-- Limpieza de advisors: search_path fijo, índices duplicados y RLS initplan.
-- Aplicada en Supabase como 20260911203826_advisor_cleanup_rls_indexes_search_path.

begin;

alter function public.pos_mesa_candado_ttl() set search_path = public, extensions, auth;
alter function public.pos_request_device() set search_path = public, extensions, auth;
alter function public.pos_request_ip() set search_path = public, extensions, auth;
alter function public.pos_request_sucursal() set search_path = public, extensions, auth;
alter function public.pos_request_token() set search_path = public, extensions, auth;
alter function public.pos_request_user_agent() set search_path = public, extensions, auth;
alter function public.saas_clave_nueva() set search_path = public, extensions, auth;
alter function public.saas_rango(text) set search_path = public, extensions, auth;

drop index if exists public.app_log_devices_sucursal_last_seen_idx;
drop index if exists public.app_log_devices_sucursal_seen_idx;
drop index if exists public.app_log_sessions_sucursal_seen_idx;
drop index if exists public.app_logs_sucursal_idx;
drop index if exists public.payments_created_at_idx;
drop index if exists public.saas_demo_solicitudes_estado_idx;

alter policy "admins manage roles" on public.user_roles
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  with check ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
alter policy "admins read all roles" on public.user_roles
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
alter policy "roles gestion admin" on public.user_roles
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  with check ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
alter policy "roles lectura propia" on public.user_roles
  using ((user_id = (select auth.uid())) or (select public.has_role((select auth.uid()), 'admin'::public.app_role)));
alter policy "users read own roles" on public.user_roles
  using (user_id = (select auth.uid()));
alter policy "desarrolladores solo ellos mismos leen" on public.saas_desarrolladores
  using (public.saas_es_admin() or (select public.has_role((select auth.uid()), 'admin'::public.app_role)));
alter policy "usuario ve su sucursal" on public.saas_usuario_sucursal
  using ((user_id = (select auth.uid())) or public.saas_es_admin());

commit;
