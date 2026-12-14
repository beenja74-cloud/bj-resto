-- Corrige la referencia ambigua a expires_at en staff_login.
-- La variable de salida expires_at no debe confundirse con staff_sessions.expires_at.

do $$
declare
  v_sql text;
  v_old text := E'delete from public.staff_sessions\n   where expires_at < now()';
  v_new text := E'delete from public.staff_sessions ss\n   where ss.expires_at < now()';
begin
  select pg_get_functiondef(p.oid) into v_sql
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'staff_login'
     and pg_get_function_identity_arguments(p.oid) = 'p_pin text';
  if v_sql is null then raise exception 'staff_login no existe'; end if;
  if position(v_old in v_sql) = 0 then raise exception 'No se encontró el fragmento ambiguo de staff_login'; end if;
  execute replace(v_sql, v_old, v_new);
end $$;
