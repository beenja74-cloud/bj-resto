-- Separa el rol global de plataforma de los administradores de restaurante.
-- Superadmin: allowlist explícita de cuentas de desarrollo.
-- Dueño: sólo su restaurante/sucursales asignadas.
-- Operador: operación del SaaS sin acceso al panel de dueño.
begin;

create or replace function public.saas_es_superadmin(_uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$
  select lower(coalesce((select u.email from auth.users u where u.id = _uid), '')) in (
    'icsllstm@gmail.com',
    'beenja74@gmail.com',
    'epcs0001@gmail.com',
    'benjamingonzalez3312@gmail.com'
  )
$$;

create or replace function public.saas_mi_rol(_uid uuid default auth.uid())
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when public.saas_es_superadmin(_uid) then 'superadmin'
    else coalesce(
      (select case when lower(e.rol) = 'superadmin' then 'dueno' else lower(e.rol) end
         from public.saas_equipo e
         join auth.users u on lower(u.email) = lower(e.correo)
        where u.id = _uid and e.activo limit 1),
      (select 'dueno' from public.saas_admins a where a.user_id = _uid limit 1),
      (select 'dueno' from public.saas_admin_correos c
         join auth.users u on lower(u.email) = lower(c.correo)
        where u.id = _uid limit 1)
    )
  end
$$;

create or replace function public.saas_es_admin(_uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$ select public.saas_rango(public.saas_mi_rol(_uid)) >= 2 $$;

create or replace function public.saas_es_dueno(_uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$ select public.saas_rango(public.saas_mi_rol(_uid)) >= 2 $$;

create or replace function public.saas_alcance_total(_uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$ select public.saas_es_superadmin(_uid) $$;

create or replace function public.saas_puede_administrar_sucursal(p_sucursal uuid, _uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.saas_es_superadmin(_uid)
    or (public.saas_es_dueno(_uid) and exists (
      select 1
        from public.saas_equipo_sucursales a
        join auth.users u on lower(u.email) = lower(a.correo)
       where u.id = _uid and a.sucursal_id = p_sucursal
    ))
$$;

create or replace function public.saas_puede_administrar_restaurante(p_restaurante uuid, _uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.saas_es_superadmin(_uid)
    or exists (
      select 1
        from public.saas_sucursales s
       where s.restaurante_id = p_restaurante
         and public.saas_puede_administrar_sucursal(s.id, _uid)
    )
$$;

revoke all on function public.saas_es_superadmin(uuid) from public;
grant execute on function public.saas_es_superadmin(uuid) to authenticated, service_role;
revoke all on function public.saas_puede_administrar_sucursal(uuid, uuid) from public;
grant execute on function public.saas_puede_administrar_sucursal(uuid, uuid) to authenticated, service_role;
revoke all on function public.saas_puede_administrar_restaurante(uuid, uuid) from public;
grant execute on function public.saas_puede_administrar_restaurante(uuid, uuid) to authenticated, service_role;

-- Tablas globales de plataforma: sólo superadmin.
 drop policy if exists "saas panel escribe" on public.saas_admin_correos;
 drop policy if exists "saas panel lee" on public.saas_admin_correos;
 create policy "platform superadmin admin correos" on public.saas_admin_correos for all to authenticated using (public.saas_es_superadmin()) with check (public.saas_es_superadmin());

 drop policy if exists "saas panel escribe" on public.saas_admins;
 drop policy if exists "saas panel lee" on public.saas_admins;
 create policy "platform superadmin admins" on public.saas_admins for all to authenticated using (public.saas_es_superadmin()) with check (public.saas_es_superadmin());

 drop policy if exists "saas equipo lee" on public.saas_equipo;
 create policy "platform superadmin equipo" on public.saas_equipo for select to authenticated using (public.saas_es_superadmin());

 drop policy if exists "equipo lee correos" on public.saas_equipo_correos;
 create policy "platform superadmin equipo correos" on public.saas_equipo_correos for select to authenticated using (public.saas_es_superadmin());

 drop policy if exists "saas panel escribe" on public.saas_restaurantes;
 drop policy if exists "saas panel lee" on public.saas_restaurantes;
 create policy "tenant owner restaurants read" on public.saas_restaurantes for select to authenticated using (public.saas_puede_administrar_restaurante(id));
 create policy "tenant owner restaurants write" on public.saas_restaurantes for update to authenticated using (public.saas_puede_administrar_restaurante(id)) with check (public.saas_puede_administrar_restaurante(id));
 create policy "platform creates restaurants" on public.saas_restaurantes for insert to authenticated with check (public.saas_es_superadmin());
 create policy "platform deletes restaurants" on public.saas_restaurantes for delete to authenticated using (public.saas_es_superadmin());

 drop policy if exists "saas panel escribe" on public.saas_sucursales;
 drop policy if exists "saas panel lee" on public.saas_sucursales;
 create policy "tenant owner branches read" on public.saas_sucursales for select to authenticated using (public.saas_puede_administrar_sucursal(id));
 create policy "tenant owner branches write" on public.saas_sucursales for update to authenticated using (public.saas_puede_administrar_sucursal(id)) with check (public.saas_puede_administrar_sucursal(id));
 create policy "platform creates branches" on public.saas_sucursales for insert to authenticated with check (public.saas_es_superadmin());
 create policy "platform deletes branches" on public.saas_sucursales for delete to authenticated using (public.saas_es_superadmin());

 drop policy if exists "equipo administra usuario sucursal" on public.saas_usuario_sucursal;
 create policy "tenant owner manages assigned users" on public.saas_usuario_sucursal for all to authenticated
 using (public.saas_puede_administrar_sucursal(sucursal_id))
 with check (public.saas_puede_administrar_sucursal(sucursal_id));

 drop policy if exists "saas panel escribe" on public.saas_config;
 drop policy if exists "saas panel lee" on public.saas_config;
 create policy "tenant owner config" on public.saas_config for all to authenticated
 using (public.saas_puede_administrar_sucursal(sucursal_id))
 with check (public.saas_puede_administrar_sucursal(sucursal_id));

 drop policy if exists "saas panel escribe" on public.saas_dias;
 drop policy if exists "saas panel lee" on public.saas_dias;
 create policy "tenant owner days" on public.saas_dias for all to authenticated
 using (public.saas_puede_administrar_sucursal(sucursal_id))
 with check (public.saas_puede_administrar_sucursal(sucursal_id));

 drop policy if exists "saas panel escribe" on public.saas_alertas;
 drop policy if exists "saas panel lee" on public.saas_alertas;
 create policy "tenant owner alerts" on public.saas_alertas for all to authenticated
 using (public.saas_puede_administrar_sucursal(sucursal_id))
 with check (public.saas_puede_administrar_sucursal(sucursal_id));

-- Branding global del SaaS sólo para plataforma. El branding por sucursal vive en saas_sucursales.
 drop policy if exists "saas estilo publico singleton" on public.saas_estilo;
 drop policy if exists "saas_estilo_admin_insert" on public.saas_estilo;
 drop policy if exists "saas_estilo_admin_update" on public.saas_estilo;
 create policy "platform public style read" on public.saas_estilo for select to anon, authenticated using (id = true);
 create policy "platform style write" on public.saas_estilo for all to authenticated using (public.saas_es_superadmin()) with check (public.saas_es_superadmin());

 drop policy if exists "saas portada publica singleton" on public.saas_portada;
 drop policy if exists "saas_portada_admin_insert" on public.saas_portada;
 drop policy if exists "saas_portada_admin_update" on public.saas_portada;
 create policy "platform public cover read" on public.saas_portada for select to anon, authenticated using (id = true);
 create policy "platform cover write" on public.saas_portada for all to authenticated using (public.saas_es_superadmin()) with check (public.saas_es_superadmin());

commit;
