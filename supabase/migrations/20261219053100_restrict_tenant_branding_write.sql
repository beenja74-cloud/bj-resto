-- El administrador puede guardar la marca, pero no eliminar la configuración global.
begin;

drop policy if exists "tenant admins style write" on public.saas_estilo;
create policy "tenant admins style insert" on public.saas_estilo
  for insert to authenticated
  with check (public.saas_es_admin());
create policy "tenant admins style update" on public.saas_estilo
  for update to authenticated
  using (public.saas_es_admin())
  with check (public.saas_es_admin());

commit;
