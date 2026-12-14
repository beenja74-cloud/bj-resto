-- 114 · Corregir columna ambigua en login de personal
begin;

do $$
declare
  v_def text;
begin
  select pg_get_functiondef(p.oid)
    into v_def
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'staff_login'
     and pg_get_function_identity_arguments(p.oid) = 'p_pin text'
   limit 1;

  if v_def is null then
    raise exception 'No existe public.staff_login(text)';
  end if;

  v_def := replace(v_def,
    'delete from public.staff_sessions where expires_at < now() - interval ''7 days'';',
    'delete from public.staff_sessions ss where ss.expires_at < now() - interval ''7 days'';');

  execute v_def;
end $$;

commit;
