-- ============================================================================
-- 99 · Estructura de la cola de solicitudes demo
--
-- Este archivo sólo crea la estructura de seguimiento. No crea restaurantes,
-- sucursales, días de prueba ni credenciales. La activación manual pertenece a
-- 102 y sólo la ejecuta el equipo autorizado.
-- ============================================================================

create table if not exists public.saas_demo_solicitudes (
  id                   uuid primary key default gen_random_uuid(),
  nombre               text not null,
  email                text not null,
  telefono             text,
  negocio              text not null,
  sucursal             text not null default 'Casa matriz',
  ciudad               text,
  tipo_negocio         text,
  mensaje              text,
  acepta_privacidad    boolean not null default false,
  restaurante_id       uuid references public.saas_restaurantes(id) on delete set null,
  sucursal_id          uuid references public.saas_sucursales(id) on delete set null,
  slug                 text,
  clave_acceso         text,
  demo_desde           date not null default current_date,
  demo_hasta           date not null default (current_date + 6),
  estado               text not null default 'nuevo'
                         check (estado in ('nuevo', 'contactado', 'convertido', 'descartado')),
  creado               timestamptz not null default now(),
  actualizado          timestamptz not null default now()
);

create index if not exists saas_demo_solicitudes_email_idx
  on public.saas_demo_solicitudes (lower(email));
create index if not exists saas_demo_solicitudes_estado_idx
  on public.saas_demo_solicitudes (estado, creado desc);

alter table public.saas_demo_solicitudes enable row level security;
revoke all on public.saas_demo_solicitudes from public, anon, authenticated;
grant all on public.saas_demo_solicitudes to service_role;

drop policy if exists "demo equipo lee" on public.saas_demo_solicitudes;
create policy "demo equipo lee" on public.saas_demo_solicitudes
  for select to authenticated using (public.saas_es_admin());

-- La implementación pública vigente se define en 102 y se endurece en 104.
-- ============================================================================
