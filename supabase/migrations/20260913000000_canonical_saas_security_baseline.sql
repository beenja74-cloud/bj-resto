-- BJresto SaaS: baseline canónica de autorización, finanzas y grants operativos
-- Aplicada en Supabase RESTO-POS el 2026-09-13.
-- No borra datos de negocio; sólo crea configuración financiera inicial por sucursal.

begin;

create or replace function public.pos_can_manage_cash()
returns boolean language sql stable security definer set search_path = public
as $$ select public.has_role(auth.uid(), 'admin') or public.saas_es_superadmin() or exists (select 1 from public.staff_ctx() c where c.role = 'admin' or 'caja' = any (coalesce(c.views, '{}'))) $$;

create or replace function public.pos_can_manage_catalog()
returns boolean language sql stable security definer set search_path = public
as $$ select public.has_role(auth.uid(), 'admin') or public.saas_es_superadmin() or exists (select 1 from public.staff_ctx() c where c.role = 'admin') $$;

create or replace function public.pos_authed()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.staff_ctx()) or public.has_role(auth.uid(), 'admin') or public.saas_es_superadmin() $$;

-- Esta función se referencia inmediatamente debajo y debe existir también en
-- instalaciones limpias antes de definir pos_has_session(). La migración de
-- cierre del boundary vuelve a endurecer la misma firma sin argumento roto.
create or replace function public.pos_sucursal_operativa(
  p_sucursal uuid default public.pos_sucursal_actual()
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select p_sucursal is not null and exists (
    select 1
      from public.saas_sucursales s
      join public.saas_restaurantes r on r.id = s.restaurante_id
     where s.id = p_sucursal
       and s.activa is true
       and coalesce(s.archivada, false) is false
       and coalesce(r.archivada, false) is false
  )
$$;

create or replace function public.pos_has_session()
returns boolean language sql stable security definer set search_path = public, extensions
as $$ select public.pos_sucursal_operativa(public.pos_actor_sucursal()) and (exists(select 1 from public.pos_try_session(public.pos_request_token())) or (auth.uid() is not null and (public.has_role(auth.uid(), 'admin') or public.saas_es_superadmin()))) $$;

revoke all on function public.pos_session_staff_id() from public;
grant execute on function public.pos_session_staff_id() to anon, authenticated, service_role;
revoke all on function public.pos_can_manage_cash() from public;
grant execute on function public.pos_can_manage_cash() to anon, authenticated, service_role;
revoke all on function public.pos_can_manage_catalog() from public;
grant execute on function public.pos_can_manage_catalog() to anon, authenticated, service_role;
revoke all on function public.pos_authed() from public;
grant execute on function public.pos_authed() to anon, authenticated, service_role;
revoke all on function public.pos_has_session() from public;
grant execute on function public.pos_has_session() to anon, authenticated, service_role;
revoke all on function public.staff_roster(text) from public;
grant execute on function public.staff_roster(text) to anon, authenticated, service_role;

-- finance_settings comenzó como singleton booleano. En este entorno estaba
-- vacía, por lo que se convierte de forma segura a una fila por sucursal.
alter table public.finance_settings drop constraint if exists finance_settings_pkey;
create unique index if not exists finance_settings_sucursal_uidx on public.finance_settings (sucursal_id);
do $$ begin
  if not exists (select 1 from pg_constraint where conname='finance_settings_sucursal_fk') then
    alter table public.finance_settings add constraint finance_settings_sucursal_fk foreign key (sucursal_id) references public.saas_sucursales(id) on delete cascade;
  end if;
end $$;
insert into public.finance_settings (sucursal_id, tenant_id)
select s.id, s.restaurante_id
from public.saas_sucursales s
where coalesce(s.activa,true)
  and not exists (select 1 from public.finance_settings f where f.sucursal_id=s.id);

-- Se conservan lecturas y mutaciones directas que el frontend usa para mesas,
-- inventario y líneas POS. Se revocan mutaciones innecesarias y pagos directos.
revoke insert, delete on public.orders from anon, authenticated;
revoke delete on public.order_lines from anon, authenticated;
revoke insert, update, delete on public.payments from anon, authenticated;
revoke insert, update, delete on public.cash_sessions from anon, authenticated;
revoke update, delete on public.inventory_movements from anon, authenticated;
revoke insert, delete on public.finance_settings from anon, authenticated;

comment on function public.pos_can_manage_cash() is 'Canonical cash authorization for admin/superadmin or staff cash view; RPCs still validate POS token.';
comment on function public.pos_can_manage_catalog() is 'Canonical catalog authorization for admin/superadmin or staff admin role.';

commit;
