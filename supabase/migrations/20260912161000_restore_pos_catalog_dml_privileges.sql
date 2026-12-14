-- El frontend POS usa una sesión basada en x-pos-token y, por diseño,
-- llega a PostgREST como anon. Las políticas RLS de catálogo ya exigen
-- pos_has_session(), pos_pertenece_a_sucursal() y tenant_rls_can_access().
-- Restauramos sólo el privilegio de tabla necesario; no se relajan las políticas.
grant select, insert, update, delete on table public.menu_items to anon;
grant select, insert, update, delete on table public.menu_categories to anon;
