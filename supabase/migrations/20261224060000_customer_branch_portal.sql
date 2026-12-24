begin;

-- El portal final se habilita por sucursal. Se activa BDM como piloto; los demás
-- locales permanecen apagados hasta que el tenant decida habilitarlos.
alter table public.saas_sucursales
  add column if not exists portal_cliente_habilitado boolean not null default false;

update public.saas_sucursales
   set portal_cliente_habilitado = true
 where lower(slug) = 'bdm-lounge'
   and activa is true
   and coalesce(archivada, false) is false;

-- pos_clientes ya contiene el saldo y las visitas aislados por sucursal.
-- auth_user_id solo vincula la credencial Auth con una ficha de ESTE local;
-- una misma cuenta Google puede tener una fila distinta en cada sucursal.
alter table public.pos_clientes
  add column if not exists auth_user_id uuid
    references auth.users(id) on delete set null;

create unique index if not exists pos_clientes_sucursal_auth_user_uidx
  on public.pos_clientes (sucursal_id, auth_user_id)
  where auth_user_id is not null;

comment on column public.pos_clientes.auth_user_id is
  'Vínculo Auth para el portal del cliente de esta sucursal; no es un perfil global SaaS.';

comment on column public.saas_sucursales.portal_cliente_habilitado is
  'Habilita el portal de fidelización para clientes finales de esta sucursal.';

-- Sólo metadatos públicos del local. No devuelve identificadores internos,
-- clientes ni datos de fidelización.
create or replace function public.customer_branch_portal_info(p_sucursal_slug text)
returns table (
  sucursal_slug text,
  sucursal_nombre text,
  restaurante_nombre text,
  logo_url text,
  color text
)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
  select s.slug, s.nombre, r.nombre, s.logo_url, s.color
    from public.saas_sucursales s
    join public.saas_restaurantes r on r.id = s.restaurante_id
   where lower(s.slug) = lower(trim(coalesce(p_sucursal_slug, '')))
     and s.portal_cliente_habilitado is true
     and s.activa is true
     and coalesce(s.archivada, false) is false
     and coalesce(r.archivada, false) is false
   limit 1
$function$;

-- Vínculo seguro: exige una sesión Google y correo confirmado por Auth.
-- La ficha debe existir previamente y coincidir de forma única dentro de ESTE local;
-- nunca se fusiona por teléfono, nombre ni correo no verificado.
create or replace function public.customer_branch_portal_link_google_email(
  p_sucursal_slug text,
  p_accept_loyalty boolean
)
returns table (cliente_id uuid, nombre text)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
declare
  v_uid uuid := auth.uid();
  v_user auth.users%rowtype;
  v_slug text := lower(trim(coalesce(p_sucursal_slug, '')));
  v_email text;
  v_matches integer;
  v_sucursal uuid;
  v_cliente_id uuid;
  v_cliente_nombre text;
  v_linked_auth_user_id uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;
  if length(v_slug) > 100 or v_slug !~ '^[a-z0-9]+([_-][a-z0-9]+)*$' then
    raise exception 'INVALID_BRANCH' using errcode = '22023';
  end if;
  if p_accept_loyalty is distinct from true then
    raise exception 'LOYALTY_CONSENT_REQUIRED' using errcode = '42501';
  end if;

  select u.* into v_user
    from auth.users u
   where u.id = v_uid;
  if not found or v_user.email is null or v_user.email_confirmed_at is null then
    raise exception 'VERIFIED_GOOGLE_EMAIL_REQUIRED' using errcode = '42501';
  end if;
  if not (
    lower(coalesce(v_user.raw_app_meta_data->>'provider', '')) = 'google'
    or coalesce(v_user.raw_app_meta_data->'providers', '[]'::jsonb) ? 'google'
  ) then
    raise exception 'GOOGLE_PROVIDER_REQUIRED' using errcode = '42501';
  end if;
  v_email := lower(btrim(v_user.email));

  select count(*)::integer
    into v_matches
    from public.saas_sucursales s
    join public.saas_restaurantes r on r.id = s.restaurante_id
   where lower(s.slug) = v_slug
     and s.portal_cliente_habilitado is true
     and s.activa is true
     and coalesce(s.archivada, false) is false
     and coalesce(r.archivada, false) is false;
  if v_matches <> 1 then
    raise exception 'BRANCH_PORTAL_UNAVAILABLE' using errcode = '22023';
  end if;

  select s.id
    into v_sucursal
    from public.saas_sucursales s
    join public.saas_restaurantes r on r.id = s.restaurante_id
   where lower(s.slug) = v_slug
     and s.portal_cliente_habilitado is true
     and s.activa is true
     and coalesce(s.archivada, false) is false
     and coalesce(r.archivada, false) is false;

  -- Una cuenta Google sólo puede corresponder a una ficha de este local.
  select c.id, c.nombre
    into v_cliente_id, v_cliente_nombre
    from public.pos_clientes c
   where c.sucursal_id = v_sucursal
     and c.auth_user_id = v_uid
   for update;
  if v_cliente_id is not null then
    update public.pos_clientes c
       set consentimiento_fidelidad = true,
           consentimiento_version = 'customer-google-email-v1',
           consentimiento_fecha = now(),
           actualizado_en = now()
     where c.id = v_cliente_id
       and c.sucursal_id = v_sucursal
     returning c.nombre into v_cliente_nombre;
    return query select v_cliente_id, v_cliente_nombre;
    return;
  end if;

  -- El correo debe identificar exactamente una ficha; las colisiones se bloquean.
  select count(*)::integer
    into v_matches
    from public.pos_clientes c
   where c.sucursal_id = v_sucursal
     and lower(btrim(coalesce(c.email, ''))) = v_email;
  if v_matches = 0 then
    raise exception 'CUSTOMER_PROFILE_NOT_FOUND' using errcode = 'P0002';
  elsif v_matches > 1 then
    raise exception 'CUSTOMER_EMAIL_AMBIGUOUS' using errcode = '23505';
  end if;

  select c.id, c.auth_user_id, c.nombre
    into v_cliente_id, v_linked_auth_user_id, v_cliente_nombre
    from public.pos_clientes c
   where c.sucursal_id = v_sucursal
     and lower(btrim(coalesce(c.email, ''))) = v_email
   for update;
  if v_linked_auth_user_id is not null and v_linked_auth_user_id <> v_uid then
    raise exception 'CUSTOMER_RECORD_ALREADY_CLAIMED' using errcode = '23505';
  end if;

  update public.pos_clientes c
     set auth_user_id = v_uid,
         consentimiento_fidelidad = true,
         consentimiento_version = 'customer-google-email-v1',
         consentimiento_fecha = now(),
         actualizado_en = now()
   where c.id = v_cliente_id
     and c.sucursal_id = v_sucursal
     and (c.auth_user_id is null or c.auth_user_id = v_uid)
   returning c.nombre into v_cliente_nombre;
  if not found then
    raise exception 'CUSTOMER_RECORD_ALREADY_CLAIMED' using errcode = '23505';
  end if;

  return query select v_cliente_id, v_cliente_nombre;
end;
$function$;

-- Resumen y saldo de la ficha vinculada a ESTE slug, nunca una lista global.
create or replace function public.customer_branch_portal_profile(p_sucursal_slug text)
returns table (
  cliente_id uuid,
  nombre text,
  sellos integer,
  meta integer,
  premio text,
  visitas integer,
  total_gastado numeric,
  premios integer,
  ecosistema_tokens integer,
  ultima_visita timestamptz,
  creado_en timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
declare
  v_uid uuid := auth.uid();
  v_slug text := lower(trim(coalesce(p_sucursal_slug, '')));
  v_sucursal uuid;
  v_meta integer := 10;
  v_premio text := '';
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;
  if length(v_slug) > 100 or v_slug !~ '^[a-z0-9]+([_-][a-z0-9]+)*$' then
    raise exception 'INVALID_BRANCH' using errcode = '22023';
  end if;

  select s.id into v_sucursal
    from public.saas_sucursales s
    join public.saas_restaurantes r on r.id = s.restaurante_id
   where lower(s.slug) = v_slug
     and s.portal_cliente_habilitado is true
     and s.activa is true
     and coalesce(s.archivada, false) is false
     and coalesce(r.archivada, false) is false;
  if v_sucursal is null then
    raise exception 'BRANCH_PORTAL_UNAVAILABLE' using errcode = '22023';
  end if;

  select coalesce(t.loyalty_goal, 10), coalesce(t.loyalty_reward, '')
    into v_meta, v_premio
    from public.carta_theme t
   where t.sucursal_id = v_sucursal
   limit 1;

  return query
  select c.id, c.nombre, coalesce(c.sellos, 0), greatest(1, coalesce(v_meta, 10)),
         coalesce(v_premio, ''), coalesce(c.visitas, 0), coalesce(c.total_gastado, 0)::numeric,
         coalesce(c.premios, 0), coalesce(c.ecosistema_tokens, 0), c.ultima_visita, c.creado_en
    from public.pos_clientes c
   where c.sucursal_id = v_sucursal
     and c.auth_user_id = v_uid
   limit 1;
end;
$function$;

-- Historial reciente de visitas, limitado y acotado por cliente y sucursal.
create or replace function public.customer_branch_portal_visits(
  p_sucursal_slug text,
  p_limit integer default 20
)
returns table (
  visita_id uuid,
  creado_en timestamptz,
  total numeric,
  sellos integer,
  items jsonb
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $function$
declare
  v_uid uuid := auth.uid();
  v_slug text := lower(trim(coalesce(p_sucursal_slug, '')));
  v_sucursal uuid;
  v_cliente uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;
  if length(v_slug) > 100 or v_slug !~ '^[a-z0-9]+([_-][a-z0-9]+)*$' then
    raise exception 'INVALID_BRANCH' using errcode = '22023';
  end if;

  select s.id into v_sucursal
    from public.saas_sucursales s
    join public.saas_restaurantes r on r.id = s.restaurante_id
   where lower(s.slug) = v_slug
     and s.portal_cliente_habilitado is true
     and s.activa is true
     and coalesce(s.archivada, false) is false
     and coalesce(r.archivada, false) is false;
  if v_sucursal is null then
    raise exception 'BRANCH_PORTAL_UNAVAILABLE' using errcode = '22023';
  end if;

  select c.id into v_cliente
    from public.pos_clientes c
   where c.sucursal_id = v_sucursal
     and c.auth_user_id = v_uid;
  if v_cliente is null then
    return;
  end if;

  return query
  select v.id, v.creado_en, coalesce(v.total, 0)::numeric,
         coalesce(v.sellos, 0), coalesce(v.items, '[]'::jsonb)
    from public.pos_cliente_visitas v
   where v.cliente_id = v_cliente
     and v.sucursal_id = v_sucursal
   order by v.creado_en desc
   limit greatest(1, least(coalesce(p_limit, 20), 50));
end;
$function$;

-- El portal anterior exponía una identidad/membresías globales. Se conserva el
-- histórico por compatibilidad, pero se deshabilita su API para authenticated.
revoke all on table public.customer_identity from public, anon, authenticated;
revoke all on table public.customer_business_membership from public, anon, authenticated;
revoke all on function public.customer_identity_get_or_create() from public, anon, authenticated;
revoke all on function public.customer_business_membership_join(text, text, boolean) from public, anon, authenticated;
revoke all on function public.customer_business_memberships_list() from public, anon, authenticated;
revoke all on function public.customer_business_membership_leave(uuid) from public, anon, authenticated;
revoke all on function public.pos_cliente_tarjeta_publica(text, text) from public, anon, authenticated;

revoke all on function public.customer_branch_portal_info(text) from public;
revoke all on function public.customer_branch_portal_link_google_email(text, boolean) from public, anon, service_role;
revoke all on function public.customer_branch_portal_profile(text) from public, anon;
revoke all on function public.customer_branch_portal_visits(text, integer) from public, anon;
grant execute on function public.customer_branch_portal_info(text) to anon, authenticated;
grant execute on function public.customer_branch_portal_link_google_email(text, boolean) to authenticated;
grant execute on function public.customer_branch_portal_profile(text) to authenticated;
grant execute on function public.customer_branch_portal_visits(text, integer) to authenticated;

commit;
