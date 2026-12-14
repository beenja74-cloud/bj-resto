-- Retira sólo políticas RLS duplicadas de forma exacta.
-- Las políticas restantes representan permisos distintos y no deben fusionarse a ciegas.
-- Aplicada en Supabase como 20260911204316_archive_redundant_exact_rls_policies.

begin;

drop policy if exists "cambios de turno alta" on public.shift_handovers;
drop policy if exists "roles gestion admin" on public.user_roles;

commit;
