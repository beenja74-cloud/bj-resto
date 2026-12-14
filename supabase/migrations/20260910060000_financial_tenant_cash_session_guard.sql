-- 115 · Aislamiento financiero por tenant y caja obligatoria para efectivo
begin;

do $$
declare
  v_def text;
  v_start integer;
  v_end integer;
  v_cash_block text := $block$
  begin
    -- La caja debe pertenecer al mismo tenant que la mesa cobrada.
    if p_cash_session_id is not null then
      select cs.id into v_session_id
        from public.cash_sessions cs
       where cs.id = p_cash_session_id
         and cs.sucursal_id = v_table.sucursal_id;
      if v_session_id is null then
        raise exception 'CAJA_TENANT_INVALIDA: la caja no pertenece al mismo local que la mesa'
          using errcode = '42501';
      end if;
    elsif v_cash_total > 0 then
      select cs.id into v_session_id
        from public.cash_sessions cs
       where cs.status = 'abierta'
         and cs.sucursal_id = v_table.sucursal_id
       order by cs.opened_at desc
       limit 1;
      if v_session_id is null then
        raise exception 'CAJA_CERRADA_SIN_TURNO: abre una caja antes de registrar efectivo'
          using errcode = '55000';
      end if;
    end if;
  end;
$block$;
begin
  select pg_get_functiondef(p.oid)
    into v_def
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'pos_checkout_offline'
     and pg_get_function_identity_arguments(p.oid) = 'p_token text, p_table_id uuid, p_order_id uuid'
   limit 1;

  if v_def is null then
    select pg_get_functiondef(p.oid)
      into v_def
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'pos_checkout_offline'
     limit 1;
  end if;

  if v_def is null then
    raise exception 'No existe public.pos_checkout_offline(...)';
  end if;

  v_start := position('  -- Caja: la del turno en que se cobró.' in v_def);
  v_end := position('  v_waiter_id := v_table.waiter_id;' in v_def);

  if v_start = 0 or v_end = 0 or v_end <= v_start then
    raise exception 'No se encontraron los marcadores del bloque de caja en pos_checkout_offline';
  end if;

  v_def := left(v_def, v_start - 1)
         || v_cash_block
         || E'\n\n'
         || substr(v_def, v_end);

  execute v_def;
end $$;

do $$
declare
  v_def text;
begin
  select pg_get_functiondef(p.oid)
    into v_def
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'pos_open_cash_session'
     and pg_get_function_identity_arguments(p.oid) = 'p_token text, p_opening_amount integer, p_client_key text'
   limit 1;

  if v_def is null then
    raise exception 'No existe public.pos_open_cash_session(...)';
  end if;

  v_def := replace(
    v_def,
    'if exists (select 1 from public.cash_sessions where status = ''abierta'') then',
    'if exists (select 1 from public.cash_sessions cs where cs.status = ''abierta'' and cs.sucursal_id = public.pos_actor_sucursal()) then'
  );

  execute v_def;
end $$;

commit;
