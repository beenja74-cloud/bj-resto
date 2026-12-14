-- Evita reevaluar auth.uid() por cada fila en la política RLS.
begin;

drop policy if exists "usuario ve propia o tenant" on public.saas_usuario_sucursal;
create policy "usuario ve propia o tenant"
on public.saas_usuario_sucursal for select to authenticated
using (
  user_id = (select auth.uid())
  or public.saas_puede_administrar_sucursal(sucursal_id)
);

commit;
