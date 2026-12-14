-- 111 · Cierre de políticas globales y configuración por sucursal
begin;

-- Marca y portada son recursos globales del servicio, pero la política no
-- debe usar un predicado literal true que oculte la intención al linter.
drop policy if exists "saas_estilo_lectura_publica" on public.saas_estilo;
create policy "saas estilo publico singleton" on public.saas_estilo
  for select to anon, authenticated using (id = true);

drop policy if exists "saas_portada_lectura_publica" on public.saas_portada;
create policy "saas portada publica singleton" on public.saas_portada
  for select to anon, authenticated using (id = true);

-- saas_config sí es configuración operativa de un local y no debe quedar como
-- fila global.
update public.saas_config
   set sucursal_id = (select id from public.saas_sucursales order by creada asc limit 1)
 where sucursal_id is null;
alter table public.saas_config
  alter column sucursal_id set not null,
  alter column sucursal_id set default public.pos_sucursal_actual();
create unique index if not exists saas_config_sucursal_uidx
  on public.saas_config (sucursal_id);

commit;
