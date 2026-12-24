begin;

-- Identidad autenticada de cliente. No duplica correo/teléfono de Auth ni se
-- vincula automáticamente con pos_clientes: esa asociación requerirá verificación.
create table if not exists public.customer_identity (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.customer_identity is
  'Identidad BJresto de un cliente autenticado. No contiene PII de contacto ni concede permisos POS.';

-- Una identidad puede participar en distintos negocios; cada negocio sólo ve
-- la membresía de su tenant por contratos/RPC propios, nunca la identidad global.
create table if not exists public.customer_business_membership (
  id uuid primary key default gen_random_uuid(),
  customer_identity_id uuid not null references public.customer_identity(id) on delete cascade,
  tenant_id uuid not null references public.saas_restaurantes(id) on delete cascade,
  status text not null default 'active'
    check (status in ('active', 'withdrawn', 'blocked')),
  terms_version text not null
    check (length(terms_version) between 1 and 40),
  consented_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_business_membership_customer_tenant_key
    unique (customer_identity_id, tenant_id),
  constraint customer_business_membership_status_dates_check
    check (
      (status = 'active' and withdrawn_at is null)
      or (status = 'withdrawn' and withdrawn_at is not null)
      or status = 'blocked'
    )
);

comment on table public.customer_business_membership is
  'Vínculo explícito de una identidad de cliente con un tenant; no comparte compras ni PII entre negocios.';

create index if not exists customer_business_membership_tenant_status_idx
  on public.customer_business_membership (tenant_id, status, joined_at desc);

alter table public.customer_identity enable row level security;
alter table public.customer_business_membership enable row level security;

revoke all on table public.customer_identity from anon, authenticated;
revoke all on table public.customer_business_membership from anon, authenticated;
grant select on table public.customer_identity to authenticated;
grant select on table public.customer_business_membership to authenticated;

drop policy if exists customer_identity_select_self on public.customer_identity;
create policy customer_identity_select_self
  on public.customer_identity
  for select
  to authenticated
  using (auth_user_id = (select auth.uid()));

drop policy if exists customer_business_membership_select_self on public.customer_business_membership;
create policy customer_business_membership_select_self
  on public.customer_business_membership
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.customer_identity ci
       where ci.id = customer_business_membership.customer_identity_id
         and ci.auth_user_id = (select auth.uid())
    )
  );

-- La identidad interna se deriva exclusivamente del JWT verificado por Supabase.
-- El cliente no puede elegir ni su auth_user_id ni el customer_id de otra persona.
create or replace function public.customer_identity_get_or_create()
returns table (customer_id uuid, created_at timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  insert into public.customer_identity (auth_user_id)
  values (v_uid)
  on conflict (auth_user_id) do nothing;

  return query
  select ci.id, ci.created_at
    from public.customer_identity ci
   where ci.auth_user_id = v_uid;
end;
$function$;

revoke all on function public.customer_identity_get_or_create() from public, anon;
grant execute on function public.customer_identity_get_or_create() to authenticated;

-- El slug identifica una sucursal pública; el tenant se resuelve en PostgreSQL.
-- No se aceptan UUID de tenant ni scope enviados por el navegador.
create or replace function public.customer_business_membership_join(
  p_sucursal_slug text,
  p_terms_version text,
  p_accept_loyalty boolean
)
returns table (
  membership_id uuid,
  tenant_id uuid,
  business_name text,
  membership_status text,
  joined_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
declare
  v_uid uuid := auth.uid();
  v_slug text := lower(trim(coalesce(p_sucursal_slug, '')));
  v_matches integer;
  v_tenants uuid[];
  v_tenant uuid;
  v_business_name text;
  v_customer_id uuid;
  v_membership_id uuid;
  v_status text;
  v_joined_at timestamptz;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;
  if v_slug !~ '^[a-z0-9]([a-z0-9-]{0,78}[a-z0-9])?$' then
    raise exception 'INVALID_BRANCH' using errcode = '22023';
  end if;
  if p_terms_version is distinct from 'cliente-fidelizacion-v1' then
    raise exception 'TERMS_VERSION_UNSUPPORTED' using errcode = '22023';
  end if;
  if p_accept_loyalty is distinct from true then
    raise exception 'LOYALTY_CONSENT_REQUIRED' using errcode = '42501';
  end if;

  select count(*)::integer, array_agg(s.restaurante_id), min(r.nombre)
    into v_matches, v_tenants, v_business_name
    from public.saas_sucursales s
    join public.saas_restaurantes r on r.id = s.restaurante_id
   where lower(s.slug) = v_slug
     and s.activa is true
     and coalesce(s.archivada, false) is false
     and coalesce(r.archivada, false) is false;

  if v_matches <> 1 then
    raise exception 'BRANCH_UNAVAILABLE' using errcode = '22023';
  end if;
  v_tenant := v_tenants[1];

  insert into public.customer_identity (auth_user_id)
  values (v_uid)
  on conflict (auth_user_id) do nothing;

  select ci.id
    into v_customer_id
    from public.customer_identity ci
   where ci.auth_user_id = v_uid;
  if v_customer_id is null then
    raise exception 'CUSTOMER_IDENTITY_UNAVAILABLE' using errcode = '55000';
  end if;

  insert into public.customer_business_membership as existing (
    customer_identity_id, tenant_id, status, terms_version, consented_at,
    joined_at, withdrawn_at, updated_at
  ) values (
    v_customer_id, v_tenant, 'active', 'cliente-fidelizacion-v1', now(), now(), null, now()
  )
  on conflict (customer_identity_id, tenant_id) do update
     set status = 'active',
         terms_version = excluded.terms_version,
         consented_at = excluded.consented_at,
         joined_at = case
           when existing.status = 'withdrawn' then excluded.joined_at
           else existing.joined_at
         end,
         withdrawn_at = null,
         updated_at = excluded.updated_at
   where existing.status <> 'blocked'
  returning existing.id, existing.status, existing.joined_at
       into v_membership_id, v_status, v_joined_at;

  if v_membership_id is null then
    raise exception 'MEMBERSHIP_UNAVAILABLE' using errcode = '42501';
  end if;

  return query
  select v_membership_id, v_tenant, v_business_name, v_status, v_joined_at;
end;
$function$;

revoke all on function public.customer_business_membership_join(text, text, boolean) from public, anon;
grant execute on function public.customer_business_membership_join(text, text, boolean) to authenticated;

create or replace function public.customer_business_memberships_list()
returns table (
  membership_id uuid,
  tenant_id uuid,
  business_name text,
  membership_status text,
  joined_at timestamptz
)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
  select m.id, m.tenant_id, r.nombre, m.status, m.joined_at
    from public.customer_business_membership m
    join public.customer_identity ci on ci.id = m.customer_identity_id
    join public.saas_restaurantes r on r.id = m.tenant_id
   where ci.auth_user_id = auth.uid()
     and m.status = 'active'
   order by r.nombre, m.joined_at desc
$function$;

revoke all on function public.customer_business_memberships_list() from public, anon;
grant execute on function public.customer_business_memberships_list() to authenticated;

create or replace function public.customer_business_membership_leave(p_tenant_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  update public.customer_business_membership m
     set status = 'withdrawn',
         withdrawn_at = now(),
         updated_at = now()
   where m.tenant_id = p_tenant_id
     and m.status = 'active'
     and exists (
       select 1
         from public.customer_identity ci
        where ci.id = m.customer_identity_id
          and ci.auth_user_id = v_uid
     );

  return found;
end;
$function$;

revoke all on function public.customer_business_membership_leave(uuid) from public, anon;
grant execute on function public.customer_business_membership_leave(uuid) to authenticated;

commit;
