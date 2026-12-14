-- El personal que entra con PIN usa el rol anon + cabecera x-pos-token.
-- Las políticas RLS ya filtran por token y sucursal, pero faltaban los GRANT
-- base: sin ellos PostgREST responde 42501 antes de evaluar RLS y la comanda
-- nunca llega a cocina. Detectado en prueba real (Tía Juana, 2026-11-16).
grant select, insert, update on table public.kitchen_tickets to anon;
grant select, insert, update, delete on table public.table_locks to anon;
grant select on table public.menu_item_recipes to anon;

grant execute on function public.pos_actor_sucursal() to anon;
grant execute on function public.saas_es_superadmin() to anon;
do $$ begin
  execute (select string_agg(format('grant execute on function %s to anon', p.oid::regprocedure), '; ')
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('pos_log_batch', 'saas_alertas_pendientes', 'staff_stats'));
end $$;
