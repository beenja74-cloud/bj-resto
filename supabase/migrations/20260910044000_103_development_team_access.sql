-- ============================================================================
-- 103 · Reparación idempotente del acceso del administrador principal
--
-- Registra el correo del dueño del servicio en las capas de autorización que
-- usa el panel general. No contiene contraseñas ni crea usuarios de Auth.
-- Puede ejecutarse después de 91; si alguna tabla opcional aún no existe, la
-- omite y deja que las migraciones base continúen en orden.
-- ============================================================================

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
   where lower(u.email) = lower(v_correo)
   limit 1;

  if v_uid is not null and to_regclass('public.saas_admins') is not null then
    insert into public.saas_admins (user_id, correo)
    values (v_uid, v_correo)
    on conflict (user_id) do update set correo = excluded.correo;
  end if;
end $$;

-- La cuenta de Auth no basta por sí sola: el panel consulta estas funciones.
-- Se recrean para reparar instalaciones con un consolidado antiguo.
do $$
begin
  if to_regclass('public.saas_equipo') is not null then
    execute $fn$
      create or replace function public.saas_mi_rol(_uid uuid default auth.uid())
      returns text language sql stable security definer set search_path = public
      as $body$
        select case
          when lower((select u.email from auth.users u where u.id = _uid)) = 'icsllstm@gmail.com'
            then 'superadmin'
          else coalesce(
          (select e.rol from public.saas_equipo e
            join auth.users u on lower(u.email) = lower(e.correo)
           where u.id = _uid and e.activo limit 1),
          (select 'dueno' from public.saas_admins a where a.user_id = _uid limit 1),
          (select 'dueno' from public.saas_admin_correos c
            join auth.users u on lower(u.email) = lower(c.correo)
           where u.id = _uid limit 1)
          )
        end
      $body$;
    $fn$;
    execute $fn$
      create or replace function public.saas_es_admin(_uid uuid default auth.uid())
      returns boolean language sql stable security definer set search_path = public
      as $body$ select public.saas_mi_rol(_uid) is not null $body$;
    $fn$;
  end if;
end $$;

grant execute on function public.saas_mi_rol(uuid) to anon, authenticated;
grant execute on function public.saas_es_admin(uuid) to anon, authenticated;

-- Verificación opcional, ejecutar con una sesión autenticada:
-- select public.saas_mi_rol();
-- Debe devolver: superadmin
-- select auth.uid(), (select email from auth.users where id = auth.uid()), public.saas_mi_rol();
-- ============================================================================
