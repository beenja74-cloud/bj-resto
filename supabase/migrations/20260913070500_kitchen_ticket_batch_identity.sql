-- Garantiza que cada comanda offline/reintentada sea única por batch_id.
-- El índice completo es necesario para que PostgREST resuelva
-- ON CONFLICT (batch_id); los valores NULL no colisionan en PostgreSQL.
alter table public.kitchen_tickets
  add column if not exists batch_id uuid;

drop index if exists public.kitchen_tickets_batch_id_key;

create unique index kitchen_tickets_batch_id_key
  on public.kitchen_tickets (batch_id);

comment on index public.kitchen_tickets_batch_id_key is
  'Deduplicación idempotente de comandas por lote único';
