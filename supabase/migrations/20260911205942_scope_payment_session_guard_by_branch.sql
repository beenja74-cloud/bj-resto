-- Evita que una caja abierta de otra sucursal bloquee el cobro actual.
do $$
declare
  v_sql text;
  v_old text;
  v_new text;
begin
  v_old := 'select id into v_open from public.cash_sessions where status = ' || chr(39) || 'abierta' || chr(39) || ' limit 1;';
  v_new := 'select id into v_open from public.cash_sessions where status = ' || chr(39) || 'abierta' || chr(39) || ' and sucursal_id = public.pos_actor_sucursal() limit 1;';
  select pg_get_functiondef(p.oid) into v_sql
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'pos_payment_session_guard';
  if v_sql is null then raise exception 'pos_payment_session_guard no existe'; end if;
  if position(v_old in v_sql) = 0 then raise exception 'No se encontró la consulta global de caja'; end if;
  execute replace(v_sql, v_old, v_new);
end $$;
