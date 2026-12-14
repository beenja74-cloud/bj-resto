-- 110 · Permisos mínimos y vistas con security_invoker
begin;

do $$
declare r record;
begin
  for r in
    select c.relname
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'v'
  loop
    execute format('alter view public.%I set (security_invoker = on)', r.relname);
    execute format('revoke all on public.%I from anon, authenticated', r.relname);
  end loop;
end $$;

-- Interfaces públicas de carta.
grant select on public.carta_theme_public to anon, authenticated;
grant select on public.menu_public_categories to anon, authenticated;
grant select on public.menu_public_items to anon, authenticated;

-- Interfaces internas sólo para usuarios de la aplicación.
grant select on public.kitchen_delivery_times to authenticated;
grant select on public.staff_safe to authenticated;
grant select on public.saas_panel to authenticated;
grant select on public.v_finance_tables to authenticated;
grant select on public.v_finance_waiters to authenticated;

commit;
