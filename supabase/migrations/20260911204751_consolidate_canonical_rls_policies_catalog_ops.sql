-- Consolida políticas permisivas de catálogo y operación conservando la unión OR de permisos existente.
-- Aplicada en Supabase como 20260911204751_consolidate_canonical_rls_policies_catalog_ops.

begin;

drop policy if exists "solo su local" on public.autoservicio_decisiones;
drop policy if exists "staff lee decisiones de su local" on public.autoservicio_decisiones;
drop policy if exists "staff registra decisiones de su local" on public.autoservicio_decisiones;
create policy "canonical autoservicio decisiones" on public.autoservicio_decisiones for all to anon, authenticated using (public.pos_pertenece_a_sucursal(sucursal_id)) with check (public.pos_pertenece_a_sucursal(sucursal_id));

drop policy if exists "carta lectura de su local" on public.carta_theme;
drop policy if exists "carta theme publica por sucursal" on public.carta_theme;
drop policy if exists "carta theme borra con vista menu" on public.carta_theme;
drop policy if exists "carta theme cambia con vista menu" on public.carta_theme;
drop policy if exists "carta theme escribe con vista menu" on public.carta_theme;
create policy "canonical carta theme select" on public.carta_theme for select to anon, authenticated using (((sucursal_id is null) or (sucursal_id = public.pos_sucursal_actual())) or ((not (sucursal_id is distinct from public.pos_sucursal_actual())) or (not (sucursal_id is distinct from public.pos_actor_sucursal())) or coalesce(public.saas_es_dueno(), false)));
create policy "canonical carta theme insert" on public.carta_theme for insert to anon, authenticated with check (public.pos_session_can_view_any(array['menu'::text, 'admin'::text]));
create policy "canonical carta theme update" on public.carta_theme for update to anon, authenticated using (public.pos_session_can_view_any(array['menu'::text, 'admin'::text])) with check (public.pos_session_can_view_any(array['menu'::text, 'admin'::text]));
create policy "canonical carta theme delete" on public.carta_theme for delete to anon, authenticated using (public.pos_session_can_view_any(array['menu'::text, 'admin'::text]));

drop policy if exists "pos escritura por vista" on public.finance_settings;
drop policy if exists "pos lectura por vista" on public.finance_settings;
drop policy if exists "solo su local" on public.finance_settings;
create policy "canonical finance settings" on public.finance_settings for all to anon, authenticated using (public.pos_session_can_view('finanzas'::text) or public.pos_pertenece_a_sucursal(sucursal_id)) with check (public.pos_session_can_view('finanzas'::text) or public.pos_pertenece_a_sucursal(sucursal_id));

drop policy if exists "pos borra carta" on public.inventory_items;
drop policy if exists "pos escritura por vista" on public.inventory_items;
drop policy if exists "pos lectura por vista" on public.inventory_items;
drop policy if exists "pos sesion crea" on public.inventory_items;
drop policy if exists "pos sesion edita" on public.inventory_items;
drop policy if exists "pos sesion lee" on public.inventory_items;
drop policy if exists "solo su local" on public.inventory_items;
create policy "canonical inventory items select" on public.inventory_items for select to anon, authenticated using (public.pos_session_can_view('inventario'::text) or public.pos_session_can_view_any(array['inventario'::text, 'inventario_ver'::text]) or public.pos_authed() or public.pos_pertenece_a_sucursal(sucursal_id));
create policy "canonical inventory items insert" on public.inventory_items for insert to anon, authenticated with check (public.pos_session_can_view('inventario'::text) or public.pos_authed() or public.pos_pertenece_a_sucursal(sucursal_id));
create policy "canonical inventory items update" on public.inventory_items for update to anon, authenticated using (public.pos_session_can_view('inventario'::text) or public.pos_authed() or public.pos_pertenece_a_sucursal(sucursal_id)) with check (public.pos_session_can_view('inventario'::text) or public.pos_authed() or public.pos_pertenece_a_sucursal(sucursal_id));
create policy "canonical inventory items delete" on public.inventory_items for delete to anon, authenticated using (public.pos_can_manage_catalog() or public.pos_session_can_view('inventario'::text) or public.pos_pertenece_a_sucursal(sucursal_id));

drop policy if exists "pos escritura por vista" on public.inventory_movements;
drop policy if exists "pos lectura por vista" on public.inventory_movements;
drop policy if exists "solo su local" on public.inventory_movements;
create policy "canonical inventory movements select" on public.inventory_movements for select to anon, authenticated using (public.pos_session_can_view('inventario'::text) or public.pos_session_can_view_any(array['inventario'::text, 'inventario_ver'::text]) or public.pos_pertenece_a_sucursal(sucursal_id));
create policy "canonical inventory movements insert" on public.inventory_movements for insert to anon, authenticated with check (public.pos_session_can_view('inventario'::text) or public.pos_pertenece_a_sucursal(sucursal_id));
create policy "canonical inventory movements update" on public.inventory_movements for update to anon, authenticated using (public.pos_session_can_view('inventario'::text) or public.pos_pertenece_a_sucursal(sucursal_id)) with check (public.pos_session_can_view('inventario'::text) or public.pos_pertenece_a_sucursal(sucursal_id));
create policy "canonical inventory movements delete" on public.inventory_movements for delete to anon, authenticated using (public.pos_session_can_view('inventario'::text) or public.pos_pertenece_a_sucursal(sucursal_id));

commit;
