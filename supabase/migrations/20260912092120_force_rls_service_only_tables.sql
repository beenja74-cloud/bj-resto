-- Las siguientes tablas son internas y se operan por RPC SECURITY DEFINER o
-- service_role. FORCE RLS evita bypass accidental del owner de la tabla.
begin;

alter table public.saas_acceso_intentos force row level security;
alter table public.saas_auditorias_web force row level security;
alter table public.saas_avisos_cobro force row level security;
alter table public.saas_clientes_privados force row level security;
alter table public.saas_cobros force row level security;
alter table public.saas_colaboraciones force row level security;
alter table public.saas_demo_rate_limits force row level security;
alter table public.saas_usuarios_privados force row level security;
alter table public.staff_login_attempts force row level security;
alter table public.staff_sessions force row level security;

commit;
