-- Las políticas de menú evalúan pos_has_session() para distinguir carta
-- pública de operación POS. El helper sólo devuelve un booleano y no expone
-- la sesión; se permite su ejecución, no acceso a staff_sessions.
revoke all on function public.pos_has_session() from public;
grant execute on function public.pos_has_session() to anon, authenticated, service_role;
