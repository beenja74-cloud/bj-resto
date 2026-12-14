-- No hacer fallback a saas_config cuando el navegador sí envió un slug.
-- Un QR/URL inválido debe devolver cero filas, nunca la carta de la instalación.
create or replace function public.pos_sucursal_actual()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.pos_request_sucursal() is not null then (
      select su.id
      from public.saas_sucursales su
      where su.slug = public.pos_request_sucursal()
      limit 1
    )
    else (
      select c.sucursal_id
      from public.saas_config c
      where c.id
    )
  end
$$;
revoke all on function public.pos_sucursal_actual() from public;
grant execute on function public.pos_sucursal_actual() to anon, authenticated, service_role;
