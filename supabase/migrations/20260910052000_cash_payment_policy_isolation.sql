-- 107 · Aislamiento final de caja y pagos
-- Las políticas RLS se combinan con OR. Por eso no basta con tener una
-- política correcta: se eliminan las políticas legacy que omitían sucursal_id.
begin;

-- Caja: conservar sólo reglas que incluyen el tenant y el rol de sesión.
 drop policy if exists "movimientos alta" on public.cash_movements;
 drop policy if exists "movimientos cambios" on public.cash_movements;
 drop policy if exists "movimientos lectura" on public.cash_movements;
 drop policy if exists "pos borra caja" on public.cash_movements;
 drop policy if exists "pos lectura" on public.cash_movements;
 drop policy if exists "pos lectura por vista" on public.cash_movements;
 drop policy if exists "pos sesion crea" on public.cash_movements;
 drop policy if exists "pos sesion edita" on public.cash_movements;
 drop policy if exists "pos sesion lee" on public.cash_movements;
 drop policy if exists "solo su local" on public.cash_movements;
 create policy "cash movements select tenant" on public.cash_movements
   for select to anon, authenticated
   using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_session_can_view_any(array['caja','caja_propia','cortes','dashboard','finanzas']));
 create policy "cash movements insert tenant" on public.cash_movements
   for insert to anon, authenticated
   with check (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_authed());
 create policy "cash movements update tenant" on public.cash_movements
   for update to anon, authenticated
   using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_authed())
   with check (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_authed());
 create policy "cash movements delete tenant" on public.cash_movements
   for delete to anon, authenticated
   using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_can_manage_cash());

 drop policy if exists "caja cambios" on public.cash_sessions;
 drop policy if exists "caja escritura" on public.cash_sessions;
 drop policy if exists "caja lectura" on public.cash_sessions;
 drop policy if exists "pos borra caja" on public.cash_sessions;
 drop policy if exists "pos caja edita" on public.cash_sessions;
 drop policy if exists "pos lectura" on public.cash_sessions;
 drop policy if exists "pos lectura por vista" on public.cash_sessions;
 drop policy if exists "pos sesion crea" on public.cash_sessions;
 drop policy if exists "pos sesion lee" on public.cash_sessions;
 drop policy if exists "solo su local" on public.cash_sessions;
 create policy "cash sessions select tenant" on public.cash_sessions
   for select to anon, authenticated
   using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_session_can_view_any(array['caja','caja_propia','cortes','dashboard','finanzas']));
 create policy "cash sessions insert tenant" on public.cash_sessions
   for insert to anon, authenticated
   with check (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_session_can_view_any(array['caja','finanzas','admin']));
 create policy "cash sessions update tenant" on public.cash_sessions
   for update to anon, authenticated
   using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_can_manage_cash())
   with check (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_can_manage_cash());
 create policy "cash sessions delete tenant" on public.cash_sessions
   for delete to anon, authenticated
   using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_can_manage_cash());

 -- Pagos: lectura y administración sólo dentro del local de la sesión.
 drop policy if exists "pos borra caja" on public.payments;
 drop policy if exists "pos caja lee pagos" on public.payments;
 drop policy if exists "pos lectura" on public.payments;
 drop policy if exists "pos lectura por vista" on public.payments;
 drop policy if exists "pos propinas propias" on public.payments;
 drop policy if exists "pos sesion edita" on public.payments;
 drop policy if exists "solo su local" on public.payments;
 create policy "payments select tenant" on public.payments
   for select to anon, authenticated
   using (public.pos_pertenece_a_sucursal(sucursal_id) and (
     public.pos_can_manage_cash()
     or public.pos_session_can_view_any(array['caja','caja_propia','cortes','dashboard','finanzas'])
     or (public.pos_session_can_view('propinas') and waiter_id is not null and waiter_id = public.pos_session_staff_id())
   ));
 create policy "payments update tenant" on public.payments
   for update to anon, authenticated
   using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_authed())
   with check (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_authed());
 create policy "payments delete tenant" on public.payments
   for delete to anon, authenticated
   using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_can_manage_cash());

commit;
