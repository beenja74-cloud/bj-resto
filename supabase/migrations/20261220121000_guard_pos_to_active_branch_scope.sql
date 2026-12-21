begin;

-- Un permiso de superadmin no convierte una sucursal archivada en operativa.
-- La misma condición se reutiliza en el contexto POS, RLS y RPCs protegidas.
create or replace function public.pos_sucursal_operativa(
  p_sucursal uuid default public.pos_sucursal_actual()
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $function$
  select p_sucursal is not null and exists (
    select 1
      from public.saas_sucursales s
      join public.saas_restaurantes r on r.id = s.restaurante_id
     where s.id = p_sucursal
       and s.activa is true
       and coalesce(s.archivada, false) is false
       and coalesce(r.archivada, false) is false
  )
$function$;

revoke all on function public.pos_sucursal_operativa(uuid) from public;
grant execute on function public.pos_sucursal_operativa(uuid) to anon, authenticated, service_role;

-- Una sucursal explícita inválida/inactiva nunca cae al local por defecto.
create or replace function public.pos_sucursal_actual()
returns uuid
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v_slug text := public.pos_request_sucursal();
  v_sucursal uuid;
begin
  if v_slug is not null then
    select s.id into v_sucursal
      from public.saas_sucursales s
      join public.saas_restaurantes r on r.id = s.restaurante_id
     where s.slug = v_slug
       and s.activa is true
       and coalesce(s.archivada, false) is false
       and coalesce(r.archivada, false) is false
     limit 1;
    return v_sucursal;
  end if;

  select c.sucursal_id into v_sucursal
    from public.saas_config c
   where c.id;
  if not public.pos_sucursal_operativa(v_sucursal) then
    return null;
  end if;
  return v_sucursal;
end;
$function$;

revoke all on function public.pos_sucursal_actual() from public;
grant execute on function public.pos_sucursal_actual() to anon, authenticated, service_role;

-- Resolver actor: header explícito, sesión PIN o membresía sólo pueden elegir
-- una sucursal operativa; si se envía un contexto inválido se falla sin fallback.
create or replace function public.pos_actor_sucursal()
returns uuid
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v_session record;
  v_sucursal uuid;
  v_requested uuid;
  v_slug text := public.pos_request_sucursal();
begin
  if v_slug is not null then
    select s.id into v_requested
      from public.saas_sucursales s
      join public.saas_restaurantes r on r.id = s.restaurante_id
     where s.slug = v_slug
       and s.activa is true
       and coalesce(s.archivada, false) is false
       and coalesce(r.archivada, false) is false
     limit 1;
    if v_requested is null then return null; end if;

    if auth.uid() is not null and (
      public.saas_es_superadmin(auth.uid())
      or public.saas_puede_administrar_sucursal(v_requested, auth.uid())
    ) then
      return v_requested;
    end if;

    begin
      select * into v_session
        from public.pos_try_session(public.pos_request_token());
      if found and v_session.staff_id is not null then
        select s.sucursal_id into v_sucursal
          from public.staff s
         where s.id = v_session.staff_id;
        if v_sucursal = v_requested and public.pos_sucursal_operativa(v_sucursal) then
          return v_sucursal;
        end if;
      end if;
    exception when others then
      v_sucursal := null;
    end;

    if auth.uid() is not null and exists (
      select 1 from public.saas_usuario_sucursal u
       where u.user_id = auth.uid()
         and u.sucursal_id = v_requested
    ) then
      return v_requested;
    end if;
    return null;
  end if;

  begin
    select * into v_session
      from public.pos_try_session(public.pos_request_token());
    if found and v_session.staff_id is not null then
      select s.sucursal_id into v_sucursal
        from public.staff s
       where s.id = v_session.staff_id;
      if v_sucursal is not null then
        return case when public.pos_sucursal_operativa(v_sucursal) then v_sucursal else null end;
      end if;
    end if;
  exception when others then
    v_sucursal := null;
  end;

  if auth.uid() is not null then
    select u.sucursal_id into v_sucursal
      from public.saas_usuario_sucursal u
     where u.user_id = auth.uid()
     limit 1;
    if v_sucursal is not null then
      return case when public.pos_sucursal_operativa(v_sucursal) then v_sucursal else null end;
    end if;
  end if;

  select c.sucursal_id into v_sucursal
    from public.saas_config c
   where c.id;
  if public.pos_sucursal_operativa(v_sucursal) then return v_sucursal; end if;
  return null;
end;
$function$;

revoke all on function public.pos_actor_sucursal() from public;
grant execute on function public.pos_actor_sucursal() to anon, authenticated, service_role;

-- RLS ya usa tenant_rls_can_access; éste ahora rechaza archivadas/inactivas
-- antes de evaluar membresías o la excepción del superadmin.
create or replace function public.pos_pertenece_a_sucursal(p_sucursal uuid)
returns boolean
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $function$
  select p_sucursal is not null
     and public.pos_sucursal_operativa(p_sucursal)
     and (
       p_sucursal = public.pos_actor_sucursal()
       or (auth.uid() is not null and public.saas_puede_administrar_sucursal(p_sucursal, auth.uid()))
       or (auth.uid() is not null and public.saas_es_superadmin(auth.uid()))
     )
$function$;

revoke all on function public.pos_pertenece_a_sucursal(uuid) from public;
grant execute on function public.pos_pertenece_a_sucursal(uuid) to anon, authenticated, service_role;

create or replace function public.tenant_rls_can_access(p_sucursal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $function$
  select p_sucursal_id is not null and public.pos_pertenece_a_sucursal(p_sucursal_id)
$function$;

revoke all on function public.tenant_rls_can_access(uuid) from public;
grant execute on function public.tenant_rls_can_access(uuid) to anon, authenticated, service_role;

-- Contexto de lectura explícito para el frontend. Tenant y sucursal los resuelve
-- Postgres; nunca se aceptan UUIDs de scope suministrados por el navegador.
create or replace function public.pos_scope_operativo()
returns table (tenant_id uuid, sucursal_id uuid, sucursal_slug text)
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v_sucursal uuid := public.pos_actor_sucursal();
begin
  if not public.pos_has_session() or v_sucursal is null
     or not public.pos_sucursal_operativa(v_sucursal) then
    raise exception 'SUCURSAL_NO_OPERATIVA' using errcode = '42501';
  end if;

  return query
  select s.restaurante_id, s.id, s.slug
    from public.saas_sucursales s
   where s.id = v_sucursal
     and s.activa is true
     and coalesce(s.archivada, false) is false
     and not exists (
       select 1 from public.saas_restaurantes r
        where r.id = s.restaurante_id
          and coalesce(r.archivada, false)
     );
  if not found then
    raise exception 'SUCURSAL_NO_OPERATIVA' using errcode = '42501';
  end if;
end;
$function$;

revoke all on function public.pos_scope_operativo() from public;
grant execute on function public.pos_scope_operativo() to anon, authenticated, service_role;

-- Las APIs con service_role deben recibir la misma resolución canónica y no
-- pueden sustituirla por un slug activo distinto del actor autenticado.
create or replace function public.pos_api_contexto(
  p_token text,
  p_sucursal text default null,
  p_action text default 'ver'
)
returns table (staff_id uuid, name text, role public.app_role, sucursal_id uuid, sucursal_slug text)
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v record;
  s record;
begin
  select * into v from public.pos_authorize(p_token, p_action);

  if p_sucursal is not null then
    select su.id, su.slug into s
      from public.saas_sucursales su
     where su.slug = p_sucursal;
  else
    select su.id, su.slug into s
     from public.saas_sucursales su
     where su.id = public.pos_actor_sucursal();
  end if;

  if s.id is null or not public.pos_sucursal_operativa(s.id) then
    raise exception 'SUCURSAL_NO_OPERATIVA' using errcode = '42501';
  end if;
  if s.id is distinct from public.pos_actor_sucursal() then
    raise exception 'SUCURSAL_NO_AUTORIZADA' using errcode = '42501';
  end if;

  staff_id := v.staff_id;
  name := v.name;
  role := v.role;
  sucursal_id := s.id;
  sucursal_slug := s.slug;
  return next;
end;
$function$;

revoke all on function public.pos_api_contexto(text, text, text) from public;
grant execute on function public.pos_api_contexto(text, text, text) to anon, authenticated, service_role;

-- Superadmin conserva permisos sobre locales operativos, nunca sobre uno dado
-- de baja. Los endpoints administrativos de restauración siguen separados.
create or replace function public.pos_puede_editar_salon()
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v_local uuid := public.pos_actor_sucursal();
  v_staff record;
begin
  if v_local is null or not public.pos_sucursal_operativa(v_local) then return false; end if;
  if public.saas_es_superadmin() then return true; end if;

  select * into v_staff from public.pos_try_session(public.pos_request_token());
  if found and v_staff.role = 'admin' and public.pos_actor_sucursal() = v_local then
    return true;
  end if;

  if auth.uid() is null then return false; end if;
  if public.saas_puede_administrar_sucursal(v_local, auth.uid()) then return true; end if;
  return exists (
    select 1 from public.saas_usuario_sucursal us
     where us.user_id = auth.uid()
       and us.sucursal_id = v_local
  );
end;
$function$;

revoke all on function public.pos_puede_editar_salon() from public;
grant execute on function public.pos_puede_editar_salon() to anon, authenticated, service_role;

commit;
