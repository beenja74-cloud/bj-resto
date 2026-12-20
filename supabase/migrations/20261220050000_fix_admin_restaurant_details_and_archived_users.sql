-- Corrige el guardado de detalles del panel y revoca accesos al archivar.
-- Las mutaciones pasan por RPCs autorizados para no depender de RLS directo.
begin;

create or replace function public.saas_restaurante_detalles_guardar(
  p_restaurante uuid,
  p_nombre text,
  p_contacto text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.saas_puede_administrar_restaurante(p_restaurante) then
    raise exception 'SIN_ALCANCE: tu cuenta no puede administrar este restaurante'
      using errcode = '42501';
  end if;
  if coalesce(btrim(p_nombre), '') = '' then
    raise exception 'el nombre no puede quedar vacio' using errcode = '22023';
  end if;

  update public.saas_restaurantes
     set nombre = left(btrim(p_nombre), 180),
         contacto = case
           when p_contacto is null then contacto
           else nullif(left(btrim(p_contacto), 180), '')
         end
   where id = p_restaurante;

  if not found then
    raise exception 'restaurante_no_encontrado' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.saas_sucursal_detalles_guardar(
  p_sucursal uuid,
  p_logo_url text default null,
  p_color text default null,
  p_direccion text default null,
  p_comuna text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.saas_puede_administrar_sucursal(p_sucursal) then
    raise exception 'SIN_ALCANCE: tu cuenta no puede administrar esta sucursal'
      using errcode = '42501';
  end if;
  if nullif(trim(coalesce(p_color, '')), '') is not null
     and trim(p_color) !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'COLOR_NO_VALIDO' using errcode = '22023';
  end if;

  update public.saas_sucursales
     set logo_url = case when p_logo_url is null then logo_url else nullif(left(trim(p_logo_url), 2048), '') end,
         color = case when p_color is null then color else nullif(trim(p_color), '') end,
         direccion = case when p_direccion is null then direccion else nullif(left(trim(p_direccion), 240), '') end,
         comuna = case when p_comuna is null then comuna else nullif(left(trim(p_comuna), 120), '') end
   where id = p_sucursal;

  if not found then
    raise exception 'sucursal_no_encontrada' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.saas_restaurante_detalles_guardar(uuid, text, text) from public, anon;
grant execute on function public.saas_restaurante_detalles_guardar(uuid, text, text) to authenticated, service_role;
revoke all on function public.saas_sucursal_detalles_guardar(uuid, text, text, text, text) from public, anon;
grant execute on function public.saas_sucursal_detalles_guardar(uuid, text, text, text, text) to authenticated, service_role;

create or replace function public.saas_restaurante_archivar(p_restaurante uuid, p_archivada boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sucursales uuid[];
begin
  if p_archivada is null then
    raise exception 'estado_archivo_invalido' using errcode = '22004';
  end if;
  if not public.saas_puede_administrar_restaurante(p_restaurante) then
    raise exception 'SIN_ALCANCE: tu cuenta no puede administrar este restaurante'
      using errcode = '42501';
  end if;

  select coalesce(array_agg(s.id), '{}'::uuid[])
    into v_sucursales
    from public.saas_sucursales s
   where s.restaurante_id = p_restaurante;

  update public.saas_restaurantes
     set archivada = p_archivada
   where id = p_restaurante;
  if not found then
    raise exception 'restaurante_no_encontrado' using errcode = 'P0002';
  end if;

  update public.saas_sucursales
     set archivada = p_archivada,
         activa = case when p_archivada then false else activa end,
         portada_visible = case when p_archivada then false else portada_visible end
   where restaurante_id = p_restaurante;

  if p_archivada and cardinality(v_sucursales) > 0 then
    update public.staff
       set active = false
     where sucursal_id = any(v_sucursales);

    delete from public.staff_sessions where sucursal_id = any(v_sucursales);
    delete from public.saas_usuario_sucursal where sucursal_id = any(v_sucursales);
    delete from public.saas_equipo_sucursales where sucursal_id = any(v_sucursales);
  end if;
end;
$$;

create or replace function public.saas_sucursal_archivar(p_sucursal uuid, p_archivada boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.saas_es_admin() then
    raise exception 'solo el equipo del servicio puede archivar sucursales';
  end if;

  update public.saas_sucursales
     set archivada = p_archivada,
         activa = case when p_archivada then false else activa end,
         portada_visible = case when p_archivada then false else portada_visible end
   where id = p_sucursal;
  if not found then
    raise exception 'sucursal_no_encontrada' using errcode = 'P0002';
  end if;

  if p_archivada then
    update public.staff set active = false where sucursal_id = p_sucursal;
    delete from public.staff_sessions where sucursal_id = p_sucursal;
    delete from public.saas_usuario_sucursal where sucursal_id = p_sucursal;
    delete from public.saas_equipo_sucursales where sucursal_id = p_sucursal;
  end if;
end;
$$;

create or replace function public.saas_purgar_restaurantes_archivados()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_count integer := 0;
  v_restaurante uuid;
  v_sucursales uuid[];
  v_staff uuid[];
begin
  for v_restaurante in
    select r.id
      from public.saas_restaurantes r
     where r.archivada is true
       and coalesce(r.archivada_en, now()) < now() - interval '30 days'
       and not exists (
         select 1 from public.saas_sucursales s
          where s.restaurante_id = r.id and coalesce(s.archivada, false) is false
       )
       and not exists (
         select 1 from public.saas_cobros c where c.restaurante_id = r.id
       )
     order by r.archivada_en
     limit 500
  loop
    select coalesce(array_agg(s.id), '{}'::uuid[])
      into v_sucursales
      from public.saas_sucursales s
     where s.restaurante_id = v_restaurante;

    select coalesce(array_agg(st.id), '{}'::uuid[])
      into v_staff
      from public.staff st
     where st.sucursal_id = any(v_sucursales);

    if cardinality(v_sucursales) > 0 then
      delete from public.staff_sessions where sucursal_id = any(v_sucursales);
      delete from public.saas_usuario_sucursal where sucursal_id = any(v_sucursales);
      delete from public.saas_equipo_sucursales where sucursal_id = any(v_sucursales);
    end if;
    if cardinality(v_staff) > 0 then
      delete from public.staff_login_attempts where staff_id = any(v_staff);
      delete from public.staff where id = any(v_staff);
    end if;

    delete from public.saas_demo_solicitudes where restaurante_id = v_restaurante;
    delete from public.saas_restaurantes where id = v_restaurante;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.saas_purgar_restaurantes_archivados() from public, anon, authenticated;
grant execute on function public.saas_purgar_restaurantes_archivados() to service_role;

commit;
