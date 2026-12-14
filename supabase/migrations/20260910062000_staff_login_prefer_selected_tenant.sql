-- 117 · Si el equipo eligió una sucursal, priorizarla en el login
begin;

do $$
declare
  v_def text;
  v_old text := 'order by s.created_at asc limit 1';
  v_new text := 'order by (s.sucursal_id = public.pos_sucursal_actual()) desc, s.created_at asc limit 1';
begin
  select pg_get_functiondef(p.oid)
    into v_def
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'staff_login'
     and pg_get_function_identity_arguments(p.oid) = 'p_pin text'
   limit 1;
  if v_def is null then raise exception 'No existe public.staff_login(text)'; end if;
  if position(v_old in v_def) = 0 then raise exception 'No se encontró el ordenamiento de staff_login'; end if;
  execute replace(v_def, v_old, v_new);
end $$;

commit;
