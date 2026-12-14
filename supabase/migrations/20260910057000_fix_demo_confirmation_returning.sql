-- 112 · Corregir RETURNING ambiguos en la provisión de demos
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
     and p.proname = 'saas_demo_confirmar'
     and pg_get_function_identity_arguments(p.oid) = 'p_id uuid, p_dias integer'
   limit 1;

  if v_def is null then
    raise exception 'No existe public.saas_demo_confirmar(uuid, integer)';
  end if;

  v_def := replace(v_def,
    'insert into public.saas_restaurantes (',
    'insert into public.saas_restaurantes as r (');
  v_def := replace(v_def,
    'returning id into v_rest_id;',
    'returning r.id into v_rest_id;');

  v_def := replace(v_def,
    'insert into public.saas_sucursales (',
    'insert into public.saas_sucursales as su (');
  v_def := replace(v_def,
    'returning id into v_suc_id;',
    'returning su.id into v_suc_id;');

  v_def := replace(v_def,
    'insert into public.menu_categories (',
    'insert into public.menu_categories as mc (');
  v_def := replace(v_def,
    'returning id into v_cat_id;',
    'returning mc.id into v_cat_id;');

  v_def := replace(v_def,
    'insert into public.sections (',
    'insert into public.sections as sec (');
  v_def := replace(v_def,
    'returning id into v_sec_id;',
    'returning sec.id into v_sec_id;');

  execute v_def;
end $$;

commit;
