begin;

create or replace function public.healthcheck()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform 1 from public.saas_sucursales limit 1;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.healthcheck() from public;
grant execute on function public.healthcheck() to anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
