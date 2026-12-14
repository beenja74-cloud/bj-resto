-- ===== 07_pos-pagos.sql =====
alter table public.payments add column if not exists discount     numeric not null default 0;
alter table public.payments add column if not exists tip_percent   numeric;
alter table public.payments add column if not exists received      numeric;
alter table public.payments add column if not exists change_given  numeric;
alter table public.payments add column if not exists note          text;
alter table public.payments add column if not exists breakdown     jsonb not null default '[]'::jsonb;
alter table public.payments add column if not exists items         jsonb not null default '[]'::jsonb;

create sequence if not exists public.payments_receipt_seq;
alter table public.payments
  add column if not exists receipt_number bigint default nextval('public.payments_receipt_seq');
alter sequence public.payments_receipt_seq owned by public.payments.receipt_number;

update public.payments
   set receipt_number = nextval('public.payments_receipt_seq')
 where receipt_number is null;

create unique index if not exists payments_receipt_number_idx
  on public.payments (receipt_number);

grant select, insert, update, delete on public.payments to authenticated;
grant select on public.payments to anon;
grant all on public.payments to service_role;
grant usage, select on sequence public.payments_receipt_seq to anon, authenticated, service_role;

-- ===== 08_pos-finanzas.sql =====
alter table public.menu_items      add column if not exists cost      numeric not null default 0;
alter table public.inventory_items add column if not exists unit_cost numeric not null default 0;

alter table public.cash_movements add column if not exists category text;
alter table public.cash_movements add column if not exists document text;
alter table public.cash_movements add column if not exists supplier text;

create index if not exists cash_movements_created_idx
  on public.cash_movements (created_at desc);

create table if not exists public.finance_settings (
  id                boolean primary key default true check (id),
  business_name     text    not null default 'BJresto',
  tax_id            text,
  address           text,
  vat_rate          numeric not null default 19,
  card_fee          numeric not null default 1.49,
  transfer_fee      numeric not null default 0,
  tip_share         numeric not null default 100,
  daily_goal        numeric not null default 0,
  monthly_goal      numeric not null default 0,
  fixed_monthly_cost numeric not null default 0,
  receipt_footer    text    not null default '¡Gracias por tu visita!',
  updated_at        timestamptz not null default now()
);

insert into public.finance_settings (id) values (true) on conflict (id) do nothing;

grant select, insert, update on public.finance_settings to anon, authenticated;
grant all on public.finance_settings to service_role;
alter table public.finance_settings enable row level security;
drop policy if exists "finanzas acceso local" on public.finance_settings;
create policy "finanzas acceso local" on public.finance_settings
  for all to anon, authenticated using (true) with check (true);

create table if not exists public.printer_profiles (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  transport    text not null default 'navegador'
               check (transport in ('navegador','red','bluetooth','usb')),
  roles        text[] not null default array['boleta']::text[],
  host         text,
  port         int    not null default 9100,
  bridge_url   text,
  device_name  text,
  service_uuid text,
  char_uuid    text,
  paper_width  int  not null default 80 check (paper_width in (58, 80)),
  chars_line   int  not null default 48,
  codepage     text not null default 'CP437',
  copies       int  not null default 1 check (copies between 1 and 5),
  cut          boolean not null default true,
  open_drawer  boolean not null default false,
  beep         boolean not null default false,
  auto_print   boolean not null default false,
  header       text,
  footer       text,
  logo_url     text,
  active       boolean not null default true,
  sort         int not null default 0,
  created_at   timestamptz not null default now()
);

create index if not exists printer_profiles_sort_idx on public.printer_profiles (sort, created_at);

grant select, insert, update, delete on public.printer_profiles to anon, authenticated;
grant all on public.printer_profiles to service_role;
alter table public.printer_profiles enable row level security;
drop policy if exists "impresoras acceso local" on public.printer_profiles;
create policy "impresoras acceso local" on public.printer_profiles
  for all to anon, authenticated using (true) with check (true);

create table if not exists public.print_jobs (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid references public.printer_profiles(id) on delete set null,
  profile_name text,
  doc         text not null,
  transport   text,
  status      text not null default 'ok' check (status in ('ok','error')),
  detail      text,
  actor_name  text,
  created_at  timestamptz not null default now()
);

create index if not exists print_jobs_created_idx on public.print_jobs (created_at desc);

grant select, insert, delete on public.print_jobs to anon, authenticated;
grant all on public.print_jobs to service_role;
alter table public.print_jobs enable row level security;
drop policy if exists "print jobs acceso local" on public.print_jobs;
create policy "print jobs acceso local" on public.print_jobs
  for all to anon, authenticated using (true) with check (true);

insert into public.printer_profiles (name, transport, roles, auto_print, sort)
select 'Impresora del navegador', 'navegador',
       array['boleta','precuenta','detalle','corte','reporte']::text[], false, 0
where not exists (select 1 from public.printer_profiles);

create or replace view public.v_finance_daily as
select
  (created_at at time zone 'America/Santiago')::date       as dia,
  count(*)                                                  as cobros,
  coalesce(sum(amount), 0)                                  as ventas,
  coalesce(sum(tip), 0)                                     as propinas,
  coalesce(sum(discount), 0)                                as descuentos,
  coalesce(sum(guests), 0)                                  as comensales,
  coalesce(sum(amount) filter (where method = 'efectivo'), 0)      as efectivo,
  coalesce(sum(amount) filter (where method = 'tarjeta'), 0)       as tarjeta,
  coalesce(sum(amount) filter (where method = 'transferencia'), 0) as transferencia
from public.payments
group by 1
order by 1 desc;

grant select on public.v_finance_daily to anon, authenticated, service_role;

create or replace view public.v_finance_products as
select
  it->>'name'                                       as producto,
  sum(coalesce((it->>'qty')::numeric, 0))           as unidades,
  sum(coalesce((it->>'total')::numeric, 0))         as venta,
  (p.created_at at time zone 'America/Santiago')::date as dia
from public.payments p
cross join lateral jsonb_array_elements(coalesce(p.items, '[]'::jsonb)) as it
group by 1, 4;

grant select on public.v_finance_products to anon, authenticated, service_role;

alter table public.finance_settings
  add column if not exists default_float integer not null default 0;

-- ===== 09_pos-mesas-color.sql =====
alter table public.restaurant_tables
  add column if not exists color text
  check (color in ('butter', 'coral', 'lime', 'sky', 'lila'));

-- ===== 10_pos-fotos-inventario.sql =====
alter table public.inventory_items add column if not exists image_url text;

-- ===== 11_pos-inventario-consumo.sql =====
create table if not exists public.menu_item_recipes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid references public.menu_items(id) on delete cascade not null,
  inventory_item_id uuid references public.inventory_items(id) on delete cascade not null,
  qty numeric not null default 1,
  created_at timestamptz not null default now(),
  unique (item_id, inventory_item_id)
);

create index if not exists menu_item_recipes_item_idx
  on public.menu_item_recipes (item_id);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  inventory_item_id uuid references public.inventory_items(id) on delete cascade not null,
  delta numeric not null,
  stock_after numeric,
  reason text not null default 'consumo',
  ticket_id uuid,
  order_id uuid,
  table_code text,
  detail text,
  actor_name text,
  created_at timestamptz not null default now()
);

create index if not exists inventory_movements_item_idx
  on public.inventory_movements (inventory_item_id, created_at desc);

create unique index if not exists inventory_movements_ticket_unique
  on public.inventory_movements (ticket_id, inventory_item_id)
  where ticket_id is not null;

alter table public.kitchen_tickets add column if not exists delivered_at timestamptz;
alter table public.order_lines add column if not exists delivered_at timestamptz;

do $$
declare t text;
begin
  foreach t in array array['menu_item_recipes','inventory_movements'] loop
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "pos acceso local" on public.%I', t);
    execute format(
      'create policy "pos acceso local" on public.%I for all to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;

insert into public.menu_item_recipes (item_id, inventory_item_id, qty)
select mi.id, ii.id, 1
from public.menu_items mi
join public.inventory_items ii
  on lower(trim(ii.name)) = lower(trim(mi.name))
on conflict (item_id, inventory_item_id) do nothing;
