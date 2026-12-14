-- Cada sucursal puede tener una caja abierta; la misma sucursal no puede abrir dos.
drop index if exists public.cash_sessions_una_abierta_idx;
create unique index cash_sessions_una_abierta_idx
  on public.cash_sessions (sucursal_id, status)
  where status = 'abierta';
