-- La caja seleccionada por checkout debe pertenecer a la sucursal cobrada.
do $$
declare
  v_def text;
  v_old text := 'select id into v_session_id from public.cash_sessions where status = ''abierta'' order by opened_at desc limit 1;';
  v_new text := 'select id into v_session_id from public.cash_sessions where status = ''abierta'' and sucursal_id = v_table.sucursal_id order by opened_at desc limit 1;';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'pos_checkout'
     and pg_get_function_identity_arguments(p.oid) = 'p_token text, p_table_id uuid, p_method text, p_discount integer, p_tip integer, p_splits integer, p_charges jsonb, p_received integer, p_note text, p_idempotency_key text'
   limit 1;
  if v_def is null then raise exception 'No existe public.pos_checkout(...)'; end if;
  if position(v_old in v_def) = 0 then raise exception 'No se encontró la selección global de caja'; end if;
  execute replace(v_def, v_old, v_new);
end $$;
