-- Fase 1 de remediación segura para RESTO-SAAS.
-- No revoca permisos públicos usados por POS/autoservicio ni cambia reglas de negocio.
-- Aplica sólo endurecimiento de search_path y elimina políticas estrictamente redundantes.

begin;

-- Evita que objetos temporales puedan sombrear nombres usados por funciones privilegiadas.
-- Se conserva el search_path existente y sólo se añade pg_temp al final.
do $do$
declare
  r record;
  existing_path text;
  safe_path text;
begin
  for r in
    select
      p.oid,
      n.nspname as schema_name,
      p.proname,
      pg_get_function_identity_arguments(p.oid) as identity_args,
      coalesce(
        (select split_part(cfg, '=', 2) from unnest(coalesce(p.proconfig, array[]::text[])) cfg where cfg like 'search_path=%' limit 1),
        'public, extensions, auth, storage'
      ) as configured_path
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where p.prosecdef
      and n.nspname in ('public', 'api')
  loop
    existing_path := trim(r.configured_path);
    if existing_path = '' then
      existing_path := 'public, extensions, auth, storage';
    end if;
    if existing_path !~ '(^|,)[[:space:]]*pg_temp([[:space:]]*,|$)' then
      safe_path := existing_path || ', pg_temp';
      execute format(
        'alter function %I.%I(%s) set search_path = %s',
        r.schema_name,
        r.proname,
        r.identity_args,
        safe_path
      );
    end if;
  end loop;
end
$do$;

-- La frontera restrictiva tenant_cascade_boundary ya exige tenant_rls_can_access(sucursal_id)
-- para todas las operaciones de estas tablas. Eliminar estas políticas permisivas duplicadas
-- conserva el aislamiento y evita una evaluación OR adicional.
drop policy if exists "solo su local" on public.kitchen_tickets;
drop policy if exists "solo su local" on public.menu_categories;
drop policy if exists "solo su local" on public.menu_item_recipes;
drop policy if exists "solo su local" on public.menu_items;
drop policy if exists "solo su local" on public.order_line_removals;
drop policy if exists "solo su local" on public.order_lines;
drop policy if exists "solo su local" on public.orders;
drop policy if exists "solo su local" on public.payment_intents;
drop policy if exists "solo su local" on public.payment_terminals;
drop policy if exists "solo su local" on public.pos_cliente_visitas;
drop policy if exists "solo su local" on public.pos_clientes;
drop policy if exists "solo su local" on public.pos_cupones;
drop policy if exists "solo su local" on public.print_jobs;
drop policy if exists "solo su local" on public.printer_profiles;
drop policy if exists "solo su local" on public.restaurant_tables;
drop policy if exists "solo su local" on public.sections;
drop policy if exists "solo su local" on public.shift_handovers;

-- Esta política es un subconjunto exacto de "roles lectura propia", que ya permite
-- al usuario leer su propio rol y además al administrador leer todos.
drop policy if exists "users read own roles" on public.user_roles;

commit;
