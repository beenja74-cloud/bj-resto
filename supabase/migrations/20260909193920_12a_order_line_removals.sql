create table if not exists public.order_line_removals (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  line_name text not null,
  qty int not null default 1,
  unit_price int not null default 0,
  was_sent boolean not null default false,
  reason text,
  removed_by_name text,
  created_at timestamptz not null default now()
);

alter table public.payments add column if not exists idempotency_key text;
alter table public.payments add column if not exists voided_at timestamptz;
alter table public.payments add column if not exists void_reason text;
alter table public.payments add column if not exists voided_by_name text;

grant all on public.order_line_removals to service_role;
alter table public.order_line_removals enable row level security;