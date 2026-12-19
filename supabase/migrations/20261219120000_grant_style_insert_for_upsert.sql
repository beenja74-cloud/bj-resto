-- upsert() exige privilegio SQL de INSERT incluso cuando encuentra la fila
-- singleton existente y termina ejecutando UPDATE. RLS sigue restringiendo la
-- operación a las políticas de superadmin o administrador autorizado.
grant insert on table public.saas_estilo to authenticated;
