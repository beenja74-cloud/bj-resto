-- Endurece finance_settings para que pertenecer a una sucursal no implique
-- automáticamente permiso para leer o modificar configuración financiera.
-- La frontera de tenant se mantiene en tenant_cascade_boundary.
begin;

drop policy if exists "canonical finance settings" on public.finance_settings;
create policy "canonical finance settings" on public.finance_settings
for all to anon, authenticated
using (
  public.pos_session_can_view_any(array['finanzas'::text, 'admin'::text])
)
with check (
  public.pos_session_can_view_any(array['finanzas'::text, 'admin'::text])
);

comment on policy "canonical finance settings" on public.finance_settings is
  'Sólo Finanzas/Admin; la pertenencia a sucursal se aplica mediante tenant_cascade_boundary.';

commit;
