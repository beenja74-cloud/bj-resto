-- El flujo de comandas usa upsert directo sobre kitchen_tickets.
-- RLS y las funciones pos_* mantienen la autorización y el aislamiento por sucursal.
grant select, insert, update on table public.kitchen_tickets to anon, authenticated;
