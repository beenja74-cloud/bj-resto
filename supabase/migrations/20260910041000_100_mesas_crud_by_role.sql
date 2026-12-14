-- ============================================================================
-- 100 · Mesas y sectores: crear y borrar sin sorpresas, con rol y local claros
--
-- Requiere: las migraciones canónicas equivalentes a 76 y 93. Es idempotente:
-- se puede correr varias
-- veces sin romper nada.
--
-- Qué arregla, en criollo:
--   1. El código de mesa era único en TODA la base: si un restaurante ya tenía
--      la mesa «A5», ningún otro local podía crearla. Ahora el código es único
--      dentro de cada local.
--   2. Los sectores no guardaban a qué local pertenecen: se veían cruzados
--      entre restaurantes y al borrarlos podían llevarse mesas ajenas.
--   3. Al crear una mesa, el local se resolvía sólo por la cabecera del
--      navegador. Si quien la creaba había entrado con PIN, la mesa quedaba en
--      el local equivocado y «desaparecía». Ahora manda el local de la persona.
--   4. En la base cualquiera con turno abierto podía crear o borrar mesas (la
--      única barrera era la pantalla). Ahora sólo jefes/administradores.
--   5. Borrar una mesa fallaba en silencio si tenía candado o pedido abierto.
--      Ahora se libera el candado y se avisa con un mensaje entendible.
-- ============================================================================

-- ── 1) El local con el que realmente se está trabajando ─────────────────────
-- Primero la sucursal de la persona (turno con PIN o cuenta), después la del
-- navegador/instalación. Esta es la que usan los valores por defecto.

create or replace function public.pos_local_de_trabajo()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.pos_actor_sucursal(), public.pos_sucursal_actual())
$$;

revoke all on function public.pos_local_de_trabajo() from public;
grant execute on function public.pos_local_de_trabajo() to anon, authenticated, service_role;

comment on function public.pos_local_de_trabajo() is
  'Local con el que se está operando: la persona manda sobre la cabecera del navegador.';

-- ── 2) Sectores con local propio ────────────────────────────────────────────

alter table public.sections
  add column if not exists sucursal_id uuid references public.saas_sucursales(id) on delete cascade;

update public.sections s
   set sucursal_id = t.sucursal_id
  from public.restaurant_tables t
 where s.sucursal_id is null
   and t.section_id = s.id
   and t.sucursal_id is not null;

update public.sections
   set sucursal_id = public.pos_sucursal_instalacion()
 where sucursal_id is null
   and public.pos_sucursal_instalacion() is not null;

alter table public.sections
  alter column sucursal_id set default public.pos_local_de_trabajo();

create index if not exists sections_sucursal_idx on public.sections (sucursal_id);

-- ── 3) Mesas: el local por defecto es el de la persona ──────────────────────

alter table public.restaurant_tables
  alter column sucursal_id set default public.pos_local_de_trabajo();

-- El código de mesa deja de ser único en toda la base y pasa a serlo por local.
do $$
declare c text;
begin
  for c in
    select con.conname
      from pg_constraint con
      join pg_class rel on rel.oid = con.conrelid
      join pg_namespace ns on ns.oid = rel.relnamespace
     where ns.nspname = 'public'
       and rel.relname = 'restaurant_tables'
       and con.contype = 'u'
       and pg_get_constraintdef(con.oid) ilike '%(code)%'
  loop
    execute format('alter table public.restaurant_tables drop constraint %I', c);
  end loop;
end $$;

create unique index if not exists restaurant_tables_codigo_por_local
  on public.restaurant_tables (sucursal_id, upper(code));

-- El candado anti-cruce ahora rellena con el local de la persona.
create or replace function public.pos_exige_mismo_local()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_actual uuid := public.pos_local_de_trabajo();
begin
  if new.sucursal_id is null then
    new.sucursal_id := v_actual;
  end if;

  if v_actual is null then
    return new;
  end if;

  if new.sucursal_id is distinct from v_actual
     and not public.pos_ve_sucursal(new.sucursal_id) then
    raise exception 'AISLAMIENTO: esta fila pertenece a otro local (%).', new.sucursal_id
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and old.sucursal_id is not null
     and new.sucursal_id is distinct from old.sucursal_id then
    raise exception 'AISLAMIENTO: no se puede mover una fila de un local a otro.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists sections_mismo_local_tg on public.sections;
create trigger sections_mismo_local_tg
  before insert or update on public.sections
  for each row execute function public.pos_exige_mismo_local();

-- ── 4) Sólo jefes tocan el salón ────────────────────────────────────────────

create or replace function public.pos_puede_editar_salon()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare v boolean := false;
begin
  -- Turno con permiso de administración (PIN de jefe o encargado con vista admin).
  if public.pos_session_can_view_any(array['admin']) then
    return true;
  end if;

  -- Equipo SaaS: estas funciones reciben UUID aunque el argumento tenga
  -- valor por defecto; se consulta la firma canónica explícitamente.
  if to_regprocedure('public.saas_es_admin(uuid)') is not null then
    execute 'select public.saas_es_admin(auth.uid())' into v;
    if coalesce(v, false) then return true; end if;
  end if;
  if to_regprocedure('public.saas_es_dueno(uuid)') is not null then
    execute 'select public.saas_es_dueno(auth.uid())' into v;
    if coalesce(v, false) then return true; end if;
  end if;

  -- Jefe de local con cuenta iniciada.
  if auth.uid() is not null and to_regclass('public.user_roles') is not null then
    select exists (
      select 1 from public.user_roles ur
       where ur.user_id = auth.uid() and ur.role::text = 'admin'
    ) into v;
    if coalesce(v, false) then return true; end if;
  end if;

  return false;
end;
$$;

revoke all on function public.pos_puede_editar_salon() from public;
grant execute on function public.pos_puede_editar_salon() to anon, authenticated, service_role;

-- Restrictiva sólo para alta y baja: los garzones siguen pudiendo abrir,
-- ocupar y liberar mesas (UPDATE), pero no crearlas ni borrarlas.
do $$
declare t text;
begin
  foreach t in array array['sections','restaurant_tables'] loop
    execute format('drop policy if exists "salon solo jefes alta" on public.%I', t);
    execute format('drop policy if exists "salon solo jefes baja" on public.%I', t);
    execute format(
      'create policy "salon solo jefes alta" on public.%I as restrictive
         for insert to anon, authenticated
         with check (public.pos_puede_editar_salon())', t);
    execute format(
      'create policy "salon solo jefes baja" on public.%I as restrictive
         for delete to anon, authenticated
         using (public.pos_puede_editar_salon())', t);
  end loop;
end $$;

-- ── 5) Funciones de alta y baja con mensajes claros ─────────────────────────

create or replace function public.pos_sector_crear(
  p_nombre text,
  p_mesas int default 0,
  p_sillas int default 4,
  p_prefijo text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_local uuid := public.pos_local_de_trabajo();
  v_id uuid;
  v_base text;
  v_n int := 1;
  v_creadas int := 0;
  v_codigo text;
begin
  if not public.pos_puede_editar_salon() then
    raise exception 'Sólo el administrador del local puede crear sectores.' using errcode = '42501';
  end if;
  if v_local is null then
    raise exception 'SIN_LOCAL: no se pudo determinar el local.' using errcode = '42501';
  end if;
  if coalesce(trim(p_nombre), '') = '' then
    raise exception 'El sector necesita un nombre.' using errcode = '22023';
  end if;

  insert into public.sections (name, sort, sucursal_id)
  values (trim(p_nombre),
          coalesce((select max(sort) + 1 from public.sections where sucursal_id = v_local), 1),
          v_local)
  returning id into v_id;

  v_base := upper(coalesce(nullif(trim(p_prefijo), ''), left(trim(p_nombre), 1)));
  while v_creadas < least(greatest(coalesce(p_mesas, 0), 0), 60) loop
    v_codigo := v_base || v_n::text;
    if not exists (
      select 1 from public.restaurant_tables
       where sucursal_id = v_local and upper(code) = upper(v_codigo)
    ) then
      insert into public.restaurant_tables (code, section_id, seats, sucursal_id)
      values (v_codigo, v_id, greatest(coalesce(p_sillas, 4), 1), v_local);
      v_creadas := v_creadas + 1;
    end if;
    v_n := v_n + 1;
    if v_n > 400 then exit; end if;
  end loop;

  return v_id;
end;
$$;

create or replace function public.pos_mesa_crear(
  p_codigo text,
  p_sector uuid default null,
  p_sillas int default 4
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_local uuid := public.pos_local_de_trabajo();
  v_id uuid;
begin
  if not public.pos_puede_editar_salon() then
    raise exception 'Sólo el administrador del local puede crear mesas.' using errcode = '42501';
  end if;
  if v_local is null then
    raise exception 'SIN_LOCAL: no se pudo determinar el local.' using errcode = '42501';
  end if;
  if coalesce(trim(p_codigo), '') = '' then
    raise exception 'La mesa necesita un número o código.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.restaurant_tables
     where sucursal_id = v_local and upper(code) = upper(trim(p_codigo))
  ) then
    raise exception 'Ya existe la mesa % en este local.', upper(trim(p_codigo)) using errcode = '23505';
  end if;
  if p_sector is not null and not exists (
    select 1 from public.sections
     where id = p_sector and (sucursal_id is null or sucursal_id = v_local)
  ) then
    raise exception 'Ese sector no pertenece a este local.' using errcode = '42501';
  end if;

  insert into public.restaurant_tables (code, section_id, seats, sucursal_id)
  values (trim(p_codigo), p_sector, greatest(coalesce(p_sillas, 4), 1), v_local)
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.pos_mesa_eliminar(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_local uuid := public.pos_local_de_trabajo();
  v_mesa public.restaurant_tables%rowtype;
begin
  if not public.pos_puede_editar_salon() then
    raise exception 'Sólo el administrador del local puede eliminar mesas.' using errcode = '42501';
  end if;

  select * into v_mesa from public.restaurant_tables where id = p_id;
  if not found then
    return true; -- ya no está: para la pantalla el resultado es el mismo
  end if;
  if v_local is not null and v_mesa.sucursal_id is distinct from v_local
     and not public.pos_ve_sucursal(v_mesa.sucursal_id) then
    raise exception 'Esa mesa es de otro local.' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.orders o
     where o.table_id = p_id and o.status = 'abierta'
  ) then
    raise exception 'La mesa % tiene un pedido abierto. Ciérralo o cóbralo antes de eliminarla.',
      v_mesa.code using errcode = '23503';
  end if;

  if to_regclass('public.table_locks') is not null then
    delete from public.table_locks where table_id = p_id;
  end if;

  delete from public.restaurant_tables where id = p_id;
  return true;
end;
$$;

create or replace function public.pos_sector_eliminar(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_local uuid := public.pos_local_de_trabajo();
  v_sector public.sections%rowtype;
  v_abiertos int;
begin
  if not public.pos_puede_editar_salon() then
    raise exception 'Sólo el administrador del local puede eliminar sectores.' using errcode = '42501';
  end if;

  select * into v_sector from public.sections where id = p_id;
  if not found then
    return true;
  end if;
  if v_local is not null and v_sector.sucursal_id is distinct from v_local
     and not public.pos_ve_sucursal(v_sector.sucursal_id) then
    raise exception 'Ese sector es de otro local.' using errcode = '42501';
  end if;

  select count(*) into v_abiertos
    from public.orders o
    join public.restaurant_tables t on t.id = o.table_id
   where t.section_id = p_id and o.status = 'abierta';

  if v_abiertos > 0 then
    raise exception 'Hay % pedido(s) abierto(s) en ese sector. Ciérralos antes de eliminarlo.', v_abiertos
      using errcode = '23503';
  end if;

  if to_regclass('public.table_locks') is not null then
    delete from public.table_locks
     where table_id in (select id from public.restaurant_tables where section_id = p_id);
  end if;

  delete from public.restaurant_tables where section_id = p_id;
  delete from public.sections where id = p_id;
  return true;
end;
$$;

revoke all on function public.pos_sector_crear(text, int, int, text) from public;
revoke all on function public.pos_mesa_crear(text, uuid, int) from public;
revoke all on function public.pos_mesa_eliminar(uuid) from public;
revoke all on function public.pos_sector_eliminar(uuid) from public;

grant execute on function public.pos_sector_crear(text, int, int, text) to anon, authenticated;
grant execute on function public.pos_mesa_crear(text, uuid, int) to anon, authenticated;
grant execute on function public.pos_mesa_eliminar(uuid) to anon, authenticated;
grant execute on function public.pos_sector_eliminar(uuid) to anon, authenticated;

comment on function public.pos_mesa_crear(text, uuid, int) is
  'Crea una mesa en el local de quien la pide, validando rol y código repetido.';
comment on function public.pos_mesa_eliminar(uuid) is
  'Elimina una mesa liberando su candado y avisando si tiene pedido abierto.';
