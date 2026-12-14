-- 109 · Políticas públicas por sucursal y logs legacy completos
begin;

-- La carta pública sólo puede leer la sucursal indicada por la cabecera del
-- navegador. El registro global queda como fallback visual sin datos internos.
drop policy if exists "carta publica theme" on public.carta_theme;
drop policy if exists "carta_theme lectura publica" on public.carta_theme;
create policy "carta theme publica por sucursal" on public.carta_theme
  for select to anon, authenticated
  using (sucursal_id is null or sucursal_id = public.pos_sucursal_actual());

drop policy if exists "carta publica categorias" on public.menu_categories;
create policy "carta categorias publicas por sucursal" on public.menu_categories
  for select to anon, authenticated
  using (sucursal_id = public.pos_sucursal_actual());

-- Los logs sin sucursal son históricos de la instalación anterior y no tienen
-- una atribución determinista. El negocio confirmó que son datos ficticios;
-- se purgan antes de hacer obligatorio el tenant para futuros eventos.
delete from public.app_logs where sucursal_id is null;
delete from public.app_log_sessions where sucursal_id is null;
delete from public.app_log_devices where sucursal_id is null;
alter table public.app_logs alter column sucursal_id set not null;
alter table public.app_log_sessions alter column sucursal_id set not null;
alter table public.app_log_devices alter column sucursal_id set not null;

commit;
