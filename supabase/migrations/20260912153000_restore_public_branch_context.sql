-- La carta pública usa las vistas menu_public_* y carta_theme_public.
-- Esas vistas filtran por pos_sucursal_actual(), por lo que anon necesita
-- ejecutar únicamente este helper de resolución (no recibe datos ni muta estado).
-- El aislamiento continúa dependiendo del slug x-pos-sucursal y del filtro SQL.
revoke all on function public.pos_sucursal_actual() from public;
grant execute on function public.pos_sucursal_actual() to anon, authenticated, service_role;
