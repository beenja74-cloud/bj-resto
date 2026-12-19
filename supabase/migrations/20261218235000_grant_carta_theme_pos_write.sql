-- La carta/autoservicio se protege con RLS; estos grants sólo habilitan
-- la operación de PostgREST para que la política canónica decida el acceso.
grant insert, update, delete on table public.carta_theme to anon, authenticated;
