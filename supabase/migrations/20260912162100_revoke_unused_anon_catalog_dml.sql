-- La escritura de catálogo debe pasar por una RPC POS con token de turno.
-- El DML directo para anon no satisfacía la frontera tenant y se revoca.
revoke insert, update, delete on table public.menu_items from anon;
revoke insert, update, delete on table public.menu_categories from anon;
