-- Retira accesos residuales que antes dependían de saas_es_admin().
-- Desde esta migración saas_es_admin() significa dueño/admin de tenant,
-- no superadmin global.
begin;

-- Personal: el dueño sólo ve personal de sus sucursales.
drop policy if exists "staff solo servicio" on public.staff;
create policy "staff tenant owner scope" on public.staff
for all to authenticated
using (public.saas_puede_administrar_sucursal(sucursal_id))
with check (public.saas_puede_administrar_sucursal(sucursal_id));

-- Asignaciones de usuario: el usuario ve su propia fila; el dueño sólo su sucursal.
drop policy if exists "usuario ve su sucursal" on public.saas_usuario_sucursal;
create policy "usuario ve propia o tenant" on public.saas_usuario_sucursal
for select to authenticated
using (user_id = auth.uid() or public.saas_puede_administrar_sucursal(sucursal_id));

-- Datos de demo y desarrollo: sólo plataforma.
drop policy if exists "config demo equipo lee" on public.saas_demo_config;
create policy "platform demo config read" on public.saas_demo_config
for select to authenticated using (public.saas_es_superadmin());

drop policy if exists "demo equipo lee" on public.saas_demo_solicitudes;
create policy "platform demo requests read" on public.saas_demo_solicitudes
for select to authenticated using (public.saas_es_superadmin());

drop policy if exists "desarrolladores solo ellos mismos leen" on public.saas_desarrolladores;
create policy "platform developers read" on public.saas_desarrolladores
for select to authenticated using (public.saas_es_superadmin());

commit;
