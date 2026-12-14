-- PostgREST necesita una restricción única completa para resolver
-- ON CONFLICT (batch_id); un índice parcial no es suficiente para upsert.
drop index if exists public.kitchen_tickets_batch_id_key;

create unique index if not exists kitchen_tickets_batch_id_key
  on public.kitchen_tickets (batch_id);
