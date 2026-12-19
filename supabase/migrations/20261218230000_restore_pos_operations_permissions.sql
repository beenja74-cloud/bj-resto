-- POS operativo: restaurar sólo los permisos necesarios para el rol anon de
-- turnos por PIN y para authenticated. La autorización real sigue en RLS,
-- pos_session_can_view y las RPC protegidas; no se abre DML sin sesión.

grant select, update on table public.restaurant_tables to anon, authenticated;
grant select on table public.sections to anon, authenticated;
grant select on table public.orders, public.order_lines to anon, authenticated;
grant select, insert, update on table public.kitchen_tickets to anon, authenticated;

grant execute on function public.pos_sector_crear(text, int, int, text) to anon, authenticated;
grant execute on function public.pos_mesa_crear(text, uuid, int) to anon, authenticated;
grant execute on function public.pos_mesa_eliminar(uuid) to anon, authenticated;
grant execute on function public.pos_sector_eliminar(uuid) to anon, authenticated;
