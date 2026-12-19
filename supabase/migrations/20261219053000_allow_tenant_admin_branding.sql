-- La vista de marca es accesible al panel del dueño y debe permitir guardar
-- la configuración cuando la cuenta tiene rol de administración del tenant.
-- El personal de turno y los operadores siguen sin acceso de escritura.
begin;

alter table public.saas_estilo enable row level security;

drop policy if exists "platform style write" on public.saas_estilo;
create policy "tenant admins style write" on public.saas_estilo
  for all to authenticated
  using (public.saas_es_admin())
  with check (public.saas_es_admin());

commit;
