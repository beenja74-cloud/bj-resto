-- =====================================================================
-- BJresto · Esquema de roles, empleados y PIN
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- roles
do $$ begin
  create type public.app_role as enum ('admin', 'garzon', 'cocina');
exception when duplicate_object then null; end $$;

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;

drop policy if exists "users read own roles" on public.user_roles;
create policy "users read own roles" on public.user_roles
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "admins read all roles" on public.user_roles;
create policy "admins read all roles" on public.user_roles
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));

drop policy if exists "admins manage roles" on public.user_roles;
create policy "admins manage roles" on public.user_roles
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- ------------------------------------------------------------ empleados
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role public.app_role not null default 'garzon',
  views text[] not null default '{}',
  active boolean not null default true,
  pin_hash text,
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.staff to authenticated;
grant all on public.staff to service_role;
alter table public.staff enable row level security;

drop policy if exists "admins manage staff" on public.staff;
create policy "admins manage staff" on public.staff
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- ------------------------------------------------------- login con PIN
create or replace function public.staff_login(p_pin text)
returns table (id uuid, name text, role public.app_role, views text[])
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  return query
  select s.id, s.name, s.role, s.views
  from public.staff s
  where s.active
    and s.pin_hash is not null
    and s.pin_hash = extensions.crypt(p_pin, s.pin_hash)
  limit 1;
end;
$$;

revoke all on function public.staff_login(text) from public;
grant execute on function public.staff_login(text) to anon, authenticated;

-- --------------------------------------------------- admin define PINes
create or replace function public.admin_set_staff_pin(p_staff_id uuid, p_pin text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Solo un administrador puede cambiar PINes';
  end if;
  if p_pin !~ '^[0-9]{4,8}$' then
    raise exception 'El PIN debe tener entre 4 y 8 dígitos';
  end if;
  if exists (
    select 1 from public.staff s
    where s.id <> p_staff_id
      and s.pin_hash is not null
      and s.pin_hash = extensions.crypt(p_pin, s.pin_hash)
  ) then
    raise exception 'Ese PIN ya está en uso por otro empleado';
  end if;

  update public.staff
     set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf'))
   where id = p_staff_id;
end;
$$;

revoke all on function public.admin_set_staff_pin(uuid, text) from public;
grant execute on function public.admin_set_staff_pin(uuid, text) to authenticated;
