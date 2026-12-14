-- Hardening de superficie RPC para funciones que no tienen caller en el
-- frontend ni en el flujo POS. La autorización de negocio permanece dentro
-- de cada función; este GRANT agrega la barrera de PostgreSQL.
-- No tocar funciones de carta pública, POS, autoservicio, caja o helpers RLS.

revoke execute on function public.saas_sincronizar_desarrollador(text) from public, anon, authenticated;
grant execute on function public.saas_sincronizar_desarrollador(text) to service_role;

revoke execute on function public.saas_restaurante_archivar(uuid, boolean) from public, anon, authenticated;
grant execute on function public.saas_restaurante_archivar(uuid, boolean) to service_role;

revoke execute on function public.saas_restaurante_renombrar(uuid, text) from public, anon, authenticated;
grant execute on function public.saas_restaurante_renombrar(uuid, text) to service_role;

revoke execute on function public.saas_usuario_privado_guardar(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.saas_usuario_privado_guardar(uuid, text, text, text, text, text) to service_role;
