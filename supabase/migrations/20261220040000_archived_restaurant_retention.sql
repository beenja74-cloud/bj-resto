-- Retención: un restaurante archivado tiene 30 días de recuperación antes de purgarse.
-- La purga sólo corre con service_role mediante pg_cron y respeta datos sujetos a
-- conservación legal: esos datos deben migrarse a un respaldo regulatorio separado.
begin;

alter table public.saas_restaurantes
  add column if not exists archivada_en timestamptz;

alter table public.saas_sucursales
  add column if not exists archivada_en timestamptz;

create or replace function public.saas_marcar_archivado()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.archivada is true and coalesce(old.archivada, false) is false then
    new.archivada_en := coalesce(new.archivada_en, now());
  elsif new.archivada is false then
    new.archivada_en := null;
  end if;
  return new;
end;
$$;

drop trigger if exists saas_restaurantes_archivada_timestamp on public.saas_restaurantes;
create trigger saas_restaurantes_archivada_timestamp
before update of archivada on public.saas_restaurantes
for each row execute function public.saas_marcar_archivado();

drop trigger if exists saas_sucursales_archivada_timestamp on public.saas_sucursales;
create trigger saas_sucursales_archivada_timestamp
before update of archivada on public.saas_sucursales
for each row execute function public.saas_marcar_archivado();

update public.saas_restaurantes
set archivada_en = coalesce(archivada_en, now())
where archivada is true and archivada_en is null;

update public.saas_sucursales
set archivada_en = coalesce(archivada_en, now())
where archivada is true and archivada_en is null;

create or replace function public.saas_purgar_restaurantes_archivados()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_count integer := 0;
  v_restaurante uuid;
begin
  for v_restaurante in
    select r.id
    from public.saas_restaurantes r
    where r.archivada is true
      and coalesce(r.archivada_en, now()) < now() - interval '30 days'
      and not exists (
        select 1 from public.saas_sucursales s
        where s.restaurante_id = r.id and coalesce(s.archivada, false) is false
      )
      and not exists (
        select 1 from public.saas_cobros c
        where c.restaurante_id = r.id
      )
    order by r.archivada_en
    limit 500
  loop
    delete from public.saas_demo_solicitudes where restaurante_id = v_restaurante;
    delete from public.saas_restaurantes where id = v_restaurante;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.saas_purgar_restaurantes_archivados() from public, anon, authenticated;
grant execute on function public.saas_purgar_restaurantes_archivados() to service_role;

select cron.schedule(
  'bjresto-purge-archived-restaurants',
  '15 3 * * *',
  $$select public.saas_purgar_restaurantes_archivados();$$
)
where not exists (
  select 1 from cron.job where jobname = 'bjresto-purge-archived-restaurants'
);

commit;
