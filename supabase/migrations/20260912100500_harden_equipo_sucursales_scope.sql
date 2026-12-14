-- El dueño sólo administra asignaciones de usuarios dentro de sucursales
-- que tiene explícitamente asignadas. El superadmin conserva alcance global.
begin;

drop policy if exists "alcance escribe" on public.saas_equipo_sucursales;
drop policy if exists "alcance lee" on public.saas_equipo_sucursales;

create policy "tenant owner assigned branches read"
on public.saas_equipo_sucursales for select to authenticated
using (public.saas_puede_administrar_sucursal(sucursal_id));

create policy "tenant owner assigned branches write"
on public.saas_equipo_sucursales for all to authenticated
using (public.saas_puede_administrar_sucursal(sucursal_id))
with check (public.saas_puede_administrar_sucursal(sucursal_id));

commit;
