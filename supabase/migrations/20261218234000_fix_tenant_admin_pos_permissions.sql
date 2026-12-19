-- Permisos POS tenant: dueño por correo, personal de turno y usuarios registrados
-- operan sólo sobre la sucursal activa. No elimina RLS ni permite cruces entre locales.
begin;

-- El dueño SaaS y los usuarios autenticados vinculados a la sucursal pueden
-- operar el salón. Un turno POS también queda limitado a su propia sucursal.
create or replace function public.pos_puede_editar_salon()
returns boolean
language plpgsql
stable security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_local uuid := public.pos_local_de_trabajo();
  v_staff record;
begin
  if v_local is null then return false; end if;
  if public.saas_es_superadmin() then return true; end if;

  select * into v_staff from public.pos_try_session(public.pos_request_token());
  if found then
    return v_staff.role = 'admin' and public.pos_actor_sucursal() = v_local;
  end if;

  if auth.uid() is null then return false; end if;
  if public.saas_puede_administrar_sucursal(v_local) then return true; end if;

  -- Usuario autenticado vinculado explícitamente a esta sucursal.
  return exists (
    select 1
      from public.saas_usuario_sucursal us
     where us.user_id = auth.uid()
       and us.sucursal_id = v_local
  );
end;
$$;

-- El correo del dueño debe tener acceso POS completo en su sucursal activa.
create or replace function public.pos_authed()
returns boolean
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  select exists (select 1 from public.staff_ctx())
      or public.has_role(auth.uid(), 'admin')
      or public.saas_es_superadmin()
      or public.pos_puede_editar_salon()
$$;

create or replace function public.pos_has_session()
returns boolean
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  select public.pos_sucursal_operativa(public.pos_actor_sucursal())
     and (exists(select 1 from public.pos_try_session(public.pos_request_token()))
       or public.pos_puede_editar_salon())
$$;

create or replace function public.pos_session_can_view(p_view text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v record;
  v_view text := case when p_view='finanzas' then 'finanzas_sucursal' else p_view end;
begin
  select * into v from public.pos_try_session(public.pos_request_token());
  if found then
    if v.role = 'admin' then return true; end if;
    if v_view = any(coalesce(v.views,'{}')) then return true; end if;
    if v_view = 'finanzas_sucursal' and 'finanzas' = any(coalesce(v.views,'{}')) then return true; end if;
  end if;
  return public.pos_puede_editar_salon();
end;
$$;

create or replace function public.pos_can_manage_cash()
returns boolean language sql stable security definer set search_path = public, extensions, pg_temp
as $$ select public.pos_puede_editar_salon() or exists (select 1 from public.staff_ctx() c where 'caja' = any(coalesce(c.views, '{}'))) $$;

create or replace function public.pos_can_manage_catalog()
returns boolean language sql stable security definer set search_path = public, extensions, pg_temp
as $$ select public.pos_puede_editar_salon() $$;

-- Los administradores por correo y usuarios registrados de la sucursal pueden
-- guardar autoservicio/carta, sin poder escribir la fila global de otro local.
drop policy if exists "canonical carta theme insert" on public.carta_theme;
drop policy if exists "canonical carta theme update" on public.carta_theme;
drop policy if exists "canonical carta theme delete" on public.carta_theme;
create policy "canonical carta theme insert" on public.carta_theme
  for insert to anon, authenticated
  with check (public.pos_puede_editar_salon() and sucursal_id = public.pos_sucursal_actual());
create policy "canonical carta theme update" on public.carta_theme
  for update to anon, authenticated
  using (public.pos_puede_editar_salon() and sucursal_id = public.pos_sucursal_actual())
  with check (public.pos_puede_editar_salon() and sucursal_id = public.pos_sucursal_actual());
create policy "canonical carta theme delete" on public.carta_theme
  for delete to anon, authenticated
  using (public.pos_puede_editar_salon() and sucursal_id = public.pos_sucursal_actual());

-- Reaplica las RPC de salón con el contrato tenant actual y liberación de
-- candados. Los pedidos abiertos siguen bloqueando el borrado.
create or replace function public.pos_sector_eliminar(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_local uuid := public.pos_local_de_trabajo();
  v_sector public.sections%rowtype;
  v_abiertos integer;
begin
  if not public.pos_puede_editar_salon() then
    raise exception 'Sólo un usuario autorizado de este local puede eliminar sectores.' using errcode='42501';
  end if;
  select * into v_sector from public.sections where id = p_id;
  if not found then return true; end if;
  if v_local is not null and v_sector.sucursal_id is distinct from v_local then
    raise exception 'Ese sector es de otro local.' using errcode='42501';
  end if;
  select count(*) into v_abiertos
    from public.orders o
    join public.restaurant_tables t on t.id=o.table_id
   where t.section_id=p_id and o.status='abierta';
  if v_abiertos > 0 then
    raise exception 'Hay % pedido(s) abierto(s) en ese sector.', v_abiertos using errcode='23503';
  end if;
  if to_regclass('public.table_locks') is not null then
    delete from public.table_locks where table_id in (select id from public.restaurant_tables where section_id=p_id);
  end if;
  delete from public.restaurant_tables where section_id=p_id;
  delete from public.sections where id=p_id;
  return true;
end;
$$;

create or replace function public.pos_mesa_eliminar(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_local uuid := public.pos_local_de_trabajo();
  v_mesa public.restaurant_tables%rowtype;
begin
  if not public.pos_puede_editar_salon() then
    raise exception 'Sólo un usuario autorizado de este local puede eliminar mesas.' using errcode='42501';
  end if;
  select * into v_mesa from public.restaurant_tables where id=p_id;
  if not found then return true; end if;
  if v_local is not null and v_mesa.sucursal_id is distinct from v_local then
    raise exception 'Esa mesa es de otro local.' using errcode='42501';
  end if;
  if exists (select 1 from public.orders where table_id=p_id and status='abierta') then
    raise exception 'La mesa % tiene un pedido abierto. Ciérralo o cóbralo antes de eliminarla.', v_mesa.code using errcode='23503';
  end if;
  if to_regclass('public.table_locks') is not null then
    delete from public.table_locks where table_id=p_id;
  end if;
  delete from public.restaurant_tables where id=p_id;
  return true;
end;
$$;

grant execute on function public.pos_sector_eliminar(uuid) to anon, authenticated;
grant execute on function public.pos_mesa_eliminar(uuid) to anon, authenticated;

grant execute on function public.pos_puede_editar_salon() to anon, authenticated, service_role;
grant execute on function public.pos_authed() to anon, authenticated, service_role;
grant execute on function public.pos_has_session() to anon, authenticated, service_role;
grant execute on function public.pos_session_can_view(text) to anon, authenticated, service_role;
grant execute on function public.pos_can_manage_cash() to anon, authenticated, service_role;
grant execute on function public.pos_can_manage_catalog() to anon, authenticated, service_role;

commit;
