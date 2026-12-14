-- Reparación idempotente de la jerarquía global de plataforma.
-- El correo normalizado es una señal explícita de superadmin; no crea usuarios Auth.

do $$
declare
  v_correo text := 'icsllstm@gmail.com';
  v_uid uuid;
begin
  if to_regclass('public.saas_desarrolladores') is not null then
    insert into public.saas_desarrolladores (correo, nota)
    values (v_correo, 'Fundador / dueño del software')
    on conflict (correo) do update set nota = excluded.nota;
  end if;

  if to_regclass('public.saas_equipo') is not null then
    insert into public.saas_equipo (correo, rol, activo, nota)
    values (v_correo, 'superadmin', true, 'Fundador / dueño del software')
    on conflict (correo) do update
      set rol = 'superadmin', activo = true, nota = excluded.nota;
  end if;

  if to_regclass('public.saas_admin_correos') is not null then
    insert into public.saas_admin_correos (correo)
    values (v_correo)
    on conflict (correo) do nothing;
  end if;

  select u.id into v_uid
    from auth.users u
   where lower(trim(u.email)) = v_correo
   limit 1;

  if v_uid is not null and to_regclass('public.saas_admins') is not null then
    insert into public.saas_admins (user_id, correo)
    values (v_uid, v_correo)
    on conflict (user_id) do update set correo = excluded.correo;
  end if;
end $$;

create or replace function public.saas_es_superadmin(_uid uuid default auth.uid())
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select lower(trim(coalesce((select u.email from auth.users u where u.id = _uid), ''))) in (
    'icsllstm@gmail.com',
    'beenja74@gmail.com',
    'epcs0001@gmail.com',
    'benjamingonzalez3312@gmail.com'
  )
$$;

create or replace function public.saas_mi_rol(_uid uuid default auth.uid())
returns text
language sql stable security definer
set search_path = public, pg_temp
as $$
  select case
    when public.saas_es_superadmin(_uid) then 'superadmin'
    else coalesce(
      (select case when lower(trim(e.rol)) = 'superadmin' then 'dueno' else lower(trim(e.rol)) end
         from public.saas_equipo e
         join auth.users u on lower(trim(u.email)) = lower(trim(e.correo))
        where u.id = _uid and e.activo
        limit 1),
      (select 'dueno' from public.saas_admins a where a.user_id = _uid limit 1),
      (select 'dueno'
         from public.saas_admin_correos c
         join auth.users u on lower(trim(u.email)) = lower(trim(c.correo))
        where u.id = _uid
        limit 1)
    )
  end
$$;

create or replace function public.saas_es_admin(_uid uuid default auth.uid())
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$ select public.saas_rango(public.saas_mi_rol(_uid)) >= 2 $$;

revoke all on function public.saas_es_superadmin(uuid) from public;
grant execute on function public.saas_es_superadmin(uuid) to authenticated, service_role;

-- La escritura global de marca y portada no depende de asignaciones de tenant.
do $$
begin
  if to_regclass('public.saas_estilo') is not null then
    execute 'alter table public.saas_estilo enable row level security';
    execute 'drop policy if exists "platform public style read" on public.saas_estilo';
    execute 'drop policy if exists "platform style write" on public.saas_estilo';
    execute 'create policy "platform public style read" on public.saas_estilo for select to anon, authenticated using (id = true)';
    execute 'create policy "platform style write" on public.saas_estilo for all to authenticated using (public.saas_es_superadmin()) with check (public.saas_es_superadmin())';
  end if;

  if to_regclass('public.saas_portada') is not null then
    execute 'alter table public.saas_portada enable row level security';
    execute 'drop policy if exists "platform public cover read" on public.saas_portada';
    execute 'drop policy if exists "platform cover write" on public.saas_portada';
    execute 'create policy "platform public cover read" on public.saas_portada for select to anon, authenticated using (id = true)';
    execute 'create policy "platform cover write" on public.saas_portada for all to authenticated using (public.saas_es_superadmin()) with check (public.saas_es_superadmin())';
  end if;
end $$;
