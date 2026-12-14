-- 108 · Completar tenant de tablas legacy y cerrar superficie heredada
begin;

-- La configuración legacy dejó permisos directos que no son necesarios: toda
-- escritura administrativa pasa por RPCs SECURITY DEFINER autorizadas.
revoke all on public.saas_accesos, public.saas_admins, public.saas_desarrolladores,
  public.saas_equipo, public.user_roles, public.staff from anon, authenticated;
revoke all on public.saas_accesos, public.saas_admins, public.saas_desarrolladores,
  public.saas_equipo, public.user_roles, public.staff from public;

-- TRUNCATE nunca debe estar disponible a roles de la aplicación.
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke truncate on table public.%I from anon, authenticated, public', r.tablename);
  end loop;
end $$;

-- El helper de reporte es interno y no debe ejecutarse con privilegios del
-- owner de la vista.
alter view public.security_isolation_report set (security_invoker = on);

-- Recetas legacy: la sucursal se deriva de producto e inventario y pasa a ser
-- obligatoria para impedir recetas cruzadas.
alter table public.menu_item_recipes
  add column if not exists sucursal_id uuid references public.saas_sucursales(id) on delete cascade;
update public.menu_item_recipes r
   set sucursal_id = m.sucursal_id
  from public.menu_items m
 where r.sucursal_id is null and r.item_id = m.id;
update public.menu_item_recipes r
   set sucursal_id = i.sucursal_id
  from public.inventory_items i
 where r.sucursal_id is null and r.inventory_item_id = i.id;
alter table public.menu_item_recipes
  alter column sucursal_id set not null,
  alter column sucursal_id set default public.pos_sucursal_actual();
create index if not exists menu_item_recipes_sucursal_idx
  on public.menu_item_recipes (sucursal_id);

-- Cobros de autoservicio ya se escriben con la sucursal del pedido.
alter table public.autoservicio_cobros
  alter column sucursal_id set not null,
  alter column sucursal_id set default public.pos_sucursal_actual();

-- Configuración legacy de carta: no se usa como interfaz pública actualmente,
-- pero queda correctamente ligada a una sucursal.
alter table public.carta_settings
  add column if not exists sucursal_id uuid references public.saas_sucursales(id) on delete cascade;
update public.carta_settings
   set sucursal_id = (select id from public.saas_sucursales order by creada asc limit 1)
 where sucursal_id is null;
alter table public.carta_settings
  alter column sucursal_id set not null,
  alter column sucursal_id set default public.pos_sucursal_actual();
create unique index if not exists carta_settings_sucursal_uidx
  on public.carta_settings (sucursal_id);
revoke all on public.carta_settings from anon, authenticated;
grant select on public.carta_settings to authenticated;
alter table public.carta_settings enable row level security;
drop policy if exists "carta settings lectura publica" on public.carta_settings;
create policy "carta settings lectura tenant" on public.carta_settings
  for select to authenticated
  using (public.pos_pertenece_a_sucursal(sucursal_id));

-- Logs nuevos nacen con tenant. Las filas históricas sin staff/client mapping
-- permanecen nullable porque no existe una atribución determinista; los RPCs
-- administrativos no exponen logs fuera del alcance solicitado.
alter table public.app_logs alter column sucursal_id set default public.pos_sucursal_actual();
alter table public.app_log_sessions alter column sucursal_id set default public.pos_sucursal_actual();
alter table public.app_log_devices alter column sucursal_id set default public.pos_sucursal_actual();
update public.app_logs l
   set sucursal_id = s.sucursal_id
  from public.staff s
 where l.sucursal_id is null and l.staff_id = s.id and s.sucursal_id is not null;
update public.app_log_sessions l
   set sucursal_id = s.sucursal_id
  from public.staff s
 where l.sucursal_id is null and l.staff_id = s.id and s.sucursal_id is not null;
update public.app_log_devices d
   set sucursal_id = x.sucursal_id
  from (
    select client_id, min(sucursal_id::text)::uuid as sucursal_id
      from public.app_logs
     where sucursal_id is not null
     group by client_id
    having count(distinct sucursal_id) = 1
  ) x
 where d.sucursal_id is null and d.client_id = x.client_id;
create index if not exists app_logs_sucursal_created_idx on public.app_logs (sucursal_id, created_at desc);
create index if not exists app_log_sessions_sucursal_started_idx on public.app_log_sessions (sucursal_id, started_at desc);
create index if not exists app_log_devices_sucursal_last_seen_idx on public.app_log_devices (sucursal_id, last_seen_at desc);

-- Elimina duplicidades de políticas heredadas del mismo alcance.
drop policy if exists "avisos de mesa alta" on public.table_locks;
drop policy if exists "avisos de mesa baja" on public.table_locks;
drop policy if exists "avisos de mesa cambio" on public.table_locks;
drop policy if exists "avisos de mesa lectura" on public.table_locks;
drop policy if exists "candado propio" on public.table_locks;
drop policy if exists "solo su local" on public.table_locks;

-- Todas las tablas públicas con RLS quedan forzadas también para su owner.
do $$
declare r record;
begin
  for r in
    select c.relname
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
  loop
    execute format('alter table public.%I force row level security', r.relname);
  end loop;
end $$;

-- Estas funciones no son API pública. Las triggers las pueden invocar como
-- owner sin conceder EXECUTE a anon/authenticated.
revoke all on function public.pos_promover_admin(text) from public, anon, authenticated;
revoke all on function public.saas_equipo_autoalta() from public, anon, authenticated;
revoke all on function public.saas_equipo_limpiar_alcance() from public, anon, authenticated;
revoke all on function public.saas_sucursal_carta_inicial() from public, anon, authenticated;
revoke all on function public.saas_vistas_recortar(uuid, text[]) from public, anon, authenticated;

commit;
