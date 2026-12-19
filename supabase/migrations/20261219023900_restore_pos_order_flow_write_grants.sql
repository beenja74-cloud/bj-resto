-- Permisos mínimos para el flujo POS autenticado por sesión/token.
-- RLS, políticas de sucursal y RPC server-side siguen siendo la autorización real.
grant update on table public.restaurant_tables to anon, authenticated;
grant update on table public.order_lines to anon, authenticated;
grant insert, update, delete on table public.table_locks to anon, authenticated;
