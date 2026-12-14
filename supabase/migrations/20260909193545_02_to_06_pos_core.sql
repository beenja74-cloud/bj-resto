-- ===== 02_pos-schema.sql =====
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  section_id uuid references public.sections(id) on delete set null,
  seats int not null default 4,
  status text not null default 'libre' check (status in ('libre','ocupada','por_pagar')),
  guests int not null default 0,
  opened_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category_id uuid references public.menu_categories(id) on delete set null,
  price int not null default 0,
  station text not null default 'cocina' check (station in ('cocina','barra')),
  available boolean not null default true,
  modifiers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  area text not null default 'Seco',
  unit text not null default 'unidades',
  stock numeric not null default 0,
  min_qty numeric not null default 0,
  par_qty numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  table_id uuid references public.restaurant_tables(id) on delete cascade,
  ticket text not null,
  status text not null default 'abierta' check (status in ('abierta','pagada','anulada')),
  created_at timestamptz not null default now()
);

create table if not exists public.order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade not null,
  item_id uuid references public.menu_items(id) on delete set null,
  name text not null,
  qty int not null default 1,
  unit_price int not null default 0,
  modifiers jsonb not null default '[]'::jsonb,
  sent boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.kitchen_tickets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  table_code text not null,
  station text not null default 'cocina' check (station in ('cocina','barra')),
  status text not null default 'pendiente' check (status in ('pendiente','preparando','listo','entregado')),
  lines jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  ticket text not null,
  table_code text not null,
  method text not null check (method in ('efectivo','tarjeta','transferencia')),
  amount int not null,
  tip int not null default 0,
  splits int not null default 1,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array[
    'sections','restaurant_tables','menu_categories','menu_items',
    'inventory_items','orders','order_lines','kitchen_tickets','payments'
  ] loop
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "pos acceso local" on public.%I', t);
    execute format(
      'create policy "pos acceso local" on public.%I for all to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;

insert into public.sections (name, sort)
select 'Sector A · Sala', 1
where not exists (select 1 from public.sections);
insert into public.sections (name, sort)
select 'Sector B · Terraza', 2
where (select count(*) from public.sections) = 1;

insert into public.menu_categories (name, sort)
select v.name, v.sort from (values
  ('Entradas',1),('Fondos',2),('Postres',3),('Bebidas',4)
) as v(name, sort)
where not exists (select 1 from public.menu_categories);

insert into public.restaurant_tables (code, section_id, seats)
select v.code, (select id from public.sections order by sort limit 1 offset v.sec), v.seats
from (values ('A1',0,4),('A2',0,4),('A3',0,6),('A4',0,2),
             ('B1',1,6),('B2',1,4),('B3',1,4),('B4',1,2)) as v(code, sec, seats)
where not exists (select 1 from public.restaurant_tables);

insert into public.menu_items (name, category_id, price, station, modifiers)
select v.name,
       (select id from public.menu_categories where name = v.cat limit 1),
       v.price, v.station, v.mods::jsonb
from (values
  ('Ceviche clásico','Entradas',8900,'cocina','[{"id":"m-sc","name":"Sin cebolla","price":0},{"id":"m-el","name":"Extra limón","price":400}]'),
  ('Sopaipillas con pebre','Entradas',6400,'cocina','[{"id":"m-pi","name":"Picante","price":0}]'),
  ('Empanadas de pino','Entradas',5800,'cocina','[{"id":"m-sc","name":"Sin cebolla","price":0}]'),
  ('Pasta a la crema','Fondos',7200,'cocina','[{"id":"m-dc","name":"Doble carne","price":2900}]'),
  ('Lomo saltado','Fondos',12900,'cocina','[{"id":"m-pi","name":"Picante","price":0}]'),
  ('Tarta de queso','Postres',5200,'cocina','[]'),
  ('Maltapaís','Bebidas',4500,'barra','[{"id":"m-sh","name":"Sin hielo","price":0}]'),
  ('Café de olla','Bebidas',2400,'barra','[]'),
  ('Cerveza lager 330ml','Bebidas',3900,'barra','[]')
) as v(name, cat, price, station, mods)
where not exists (select 1 from public.menu_items);

insert into public.inventory_items (name, area, unit, stock, min_qty, par_qty)
select * from (values
  ('Leche entera 1L','Barril','unidades',2,6,12),
  ('Corvina fresca','Fresco','kg',4,8,20),
  ('Queso parmesano','Seco','kg',9,10,15),
  ('Cerveza lager 330ml','Barril','unidades',48,24,60),
  ('Harina','Seco','kg',26,15,40),
  ('Palta Hass','Fresco','kg',5,6,14)
) as v(name, area, unit, stock, min_qty, par_qty)
where not exists (select 1 from public.inventory_items);

-- ===== 03_pos-extras.sql =====
alter table public.menu_items add column if not exists image_url text;
alter table public.menu_items add column if not exists description text;

alter table public.restaurant_tables
  add column if not exists waiter_id uuid references public.staff(id) on delete set null;

create index if not exists restaurant_tables_waiter_idx
  on public.restaurant_tables (waiter_id);

create or replace function public.staff_roster()
returns table (id uuid, name text, role public.app_role)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.name, s.role
  from public.staff s
  where s.active
  order by s.name
$$;

revoke all on function public.staff_roster() from public;
grant execute on function public.staff_roster() to anon, authenticated;

grant select on public.menu_items to anon;
grant select on public.menu_categories to anon;

alter table public.order_lines add column if not exists sent_at timestamptz;

-- ===== 04_pos-caja.sql =====
create table if not exists public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  opened_at timestamptz not null default now(),
  opened_by uuid,
  opened_by_name text,
  opening_amount int not null default 0,
  closed_at timestamptz,
  closed_by uuid,
  closed_by_name text,
  counted_cash int,
  counted_card int,
  counted_transfer int,
  notes text,
  status text not null default 'abierta' check (status in ('abierta','cerrada')),
  created_at timestamptz not null default now()
);

create table if not exists public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.cash_sessions(id) on delete cascade,
  kind text not null check (kind in ('ingreso','retiro','gasto')),
  amount int not null,
  reason text,
  staff_id uuid,
  staff_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.shift_handovers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.cash_sessions(id) on delete set null,
  from_staff_id uuid,
  from_staff_name text,
  to_staff_id uuid,
  to_staff_name text,
  counted_cash int not null default 0,
  expected_cash int not null default 0,
  difference int not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.payments add column if not exists cash_session_id uuid;
create index if not exists payments_cash_session_idx on public.payments (cash_session_id);
create index if not exists cash_movements_session_idx on public.cash_movements (session_id);

do $$
declare t text;
begin
  foreach t in array array['cash_sessions','cash_movements','shift_handovers'] loop
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "pos acceso local" on public.%I', t);
    execute format(
      'create policy "pos acceso local" on public.%I for all to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'payments','orders','order_lines','restaurant_tables','kitchen_tickets',
    'cash_sessions','cash_movements','shift_handovers'
  ] loop
    execute format('alter table public.%I replica identity full', t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ===== 05_pos-fixes.sql =====
alter table public.menu_items add column if not exists image_url text;
alter table public.menu_items add column if not exists description text;

grant select on public.menu_items to anon, authenticated;
grant select on public.menu_categories to anon, authenticated;

alter table public.menu_items enable row level security;
alter table public.menu_categories enable row level security;

drop policy if exists "carta publica items" on public.menu_items;
create policy "carta publica items" on public.menu_items
  for select to anon, authenticated using (true);

drop policy if exists "carta publica categorias" on public.menu_categories;
create policy "carta publica categorias" on public.menu_categories
  for select to anon, authenticated using (true);

alter table public.order_lines
  add column if not exists priority text not null default 'normal';
alter table public.order_lines
  add column if not exists note text;
alter table public.order_lines drop constraint if exists order_lines_priority_check;
alter table public.order_lines
  add constraint order_lines_priority_check
  check (priority in ('normal','urgente','primero','alergia','espera'));

alter table public.kitchen_tickets
  add column if not exists priority text not null default 'normal';
alter table public.kitchen_tickets
  add column if not exists alert_note text;
alter table public.kitchen_tickets drop constraint if exists kitchen_tickets_priority_check;
alter table public.kitchen_tickets
  add constraint kitchen_tickets_priority_check
  check (priority in ('normal','urgente','primero','alergia','espera'));

alter table public.restaurant_tables add column if not exists opened_at timestamptz;
alter table public.orders
  add column if not exists waiter_id uuid references public.staff(id) on delete set null;
alter table public.orders add column if not exists waiter_name text;

create index if not exists orders_waiter_idx on public.orders (waiter_id);

alter table public.payments add column if not exists cashier_id uuid;
alter table public.payments add column if not exists cashier_name text;
alter table public.payments add column if not exists waiter_id uuid;

create index if not exists payments_cashier_idx on public.payments (cashier_id);

-- ===== 06_pos-metrics.sql =====
alter table public.payments add column if not exists waiter_id uuid;
alter table public.payments add column if not exists waiter_name text;
alter table public.payments add column if not exists service_minutes int;
alter table public.payments add column if not exists guests int;

create index if not exists payments_waiter_idx on public.payments (waiter_id);
create index if not exists payments_created_idx on public.payments (created_at desc);
