-- ============================================================================
-- 104 · Endurecimiento de solicitudes públicas de demo
--
-- La solicitud sólo deja un prospecto pendiente. La creación de restaurante,
-- sucursal, carta inicial, días gratuitos y credenciales sigue siendo manual
-- desde el panel del equipo, mediante saas_demo_confirmar (102).
--
-- Esta migración no contiene datos de clientes ni contraseñas.
-- ============================================================================

create table if not exists public.saas_demo_rate_limits (
  tipo             text not null,
  identidad_hash   text not null,
  ventana_inicio   timestamptz not null,
  solicitudes      integer not null default 0,
  actualizado      timestamptz not null default now(),
  primary key (tipo, identidad_hash, ventana_inicio),
  check (solicitudes >= 0)
);

revoke all on public.saas_demo_rate_limits from public, anon, authenticated;
grant all on public.saas_demo_rate_limits to service_role;
alter table public.saas_demo_rate_limits enable row level security;

create or replace function public.saas_demo_rate_limit(
  p_tipo text,
  p_identidad text,
  p_limite integer,
  p_minutos integer
)
returns boolean
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_tipo text := left(btrim(coalesce(p_tipo, '')), 40);
  v_identidad text := left(btrim(coalesce(p_identidad, '')), 256);
  v_minutos integer := greatest(1, least(coalesce(p_minutos, 60), 1440));
  v_limite integer := greatest(1, least(coalesce(p_limite, 1), 100));
  v_epoch bigint;
  v_inicio timestamptz;
  v_count integer;
begin
  if v_tipo = '' or v_identidad = '' then
    return true;
  end if;

  v_epoch := floor(extract(epoch from now()) / (v_minutos * 60))::bigint
              * (v_minutos * 60);
  v_inicio := to_timestamp(v_epoch);

  insert into public.saas_demo_rate_limits (
    tipo, identidad_hash, ventana_inicio, solicitudes, actualizado
  ) values (
    v_tipo,
    encode(extensions.digest(v_identidad, 'sha256'), 'hex'),
    v_inicio,
    1,
    now()
  )
  on conflict (tipo, identidad_hash, ventana_inicio)
  do update set
    solicitudes = public.saas_demo_rate_limits.solicitudes + 1,
    actualizado = now()
  returning solicitudes into v_count;

  return v_count > v_limite;
end;
$$;

revoke all on function public.saas_demo_rate_limit(text, text, integer, integer)
  from public, anon, authenticated;

-- Sólo la función pública con nombre explícito puede recibir solicitudes.
-- La función 102 queda como implementación protegida llamada internamente.
revoke all on function public.saas_demo_solicitar(
  text, text, text, text, text, text, text, text, boolean, text
) from anon, authenticated;

create or replace function public.saas_demo_solicitar_revision(
  p_nombre             text,
  p_email              text,
  p_telefono           text default null,
  p_negocio            text default null,
  p_sucursal           text default 'Casa matriz',
  p_ciudad             text default null,
  p_tipo_negocio       text default null,
  p_mensaje            text default null,
  p_acepta_privacidad  boolean default false,
  p_honeypot           text default null
)
returns table (
  id             uuid,
  nombre         text,
  email          text,
  negocio        text,
  sucursal       text,
  restaurante_id uuid,
  sucursal_id    uuid,
  slug           text,
  demo_desde     date,
  demo_hasta     date,
  estado         text
)
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_nombre text := regexp_replace(btrim(coalesce(p_nombre, '')), '[[:cntrl:]]', '', 'g');
  v_email text := lower(regexp_replace(btrim(coalesce(p_email, '')), '[[:cntrl:]]', '', 'g'));
  v_telefono_raw text := regexp_replace(btrim(coalesce(p_telefono, '')), '[[:cntrl:]]', '', 'g');
  v_telefono text := regexp_replace(v_telefono_raw, '[^0-9]', '', 'g');
  v_negocio text := regexp_replace(btrim(coalesce(p_negocio, '')), '[[:cntrl:]]', '', 'g');
  v_sucursal text := regexp_replace(btrim(coalesce(p_sucursal, 'Casa matriz')), '[[:cntrl:]]', '', 'g');
  v_ciudad text := nullif(regexp_replace(btrim(coalesce(p_ciudad, '')), '[[:cntrl:]]', '', 'g'), '');
  v_tipo text := nullif(regexp_replace(btrim(coalesce(p_tipo_negocio, '')), '[[:cntrl:]]', '', 'g'), '');
  v_mensaje text := nullif(regexp_replace(btrim(coalesce(p_mensaje, '')), '[[:cntrl:]]', '', 'g'), '');
  v_identidad text;
begin
  if nullif(btrim(coalesce(p_honeypot, '')), '') is not null then
    raise exception 'SOLICITUD_INVALIDA' using errcode = '22023';
  end if;
  if not coalesce(p_acepta_privacidad, false) then
    raise exception 'ACEPTA_PRIVACIDAD: debes aceptar el uso de tus datos para contactarte'
      using errcode = '22023';
  end if;
  if length(v_nombre) < 2 or length(v_nombre) > 160 or v_nombre ~ '[<>]' then
    raise exception 'NOMBRE_INVALIDO: revisa tu nombre' using errcode = '22023';
  end if;
  if length(v_email) < 5 or length(v_email) > 254
     or v_email !~ '^[^@[:space:]<>]+@[^@[:space:]<>]+\.[^@[:space:]<>]+$' then
    raise exception 'EMAIL_INVALIDO: escribe un correo válido' using errcode = '22023';
  end if;
  if length(v_negocio) < 2 or length(v_negocio) > 160 or v_negocio ~ '[<>]' then
    raise exception 'NEGOCIO_INVALIDO: revisa el nombre del restaurante'
      using errcode = '22023';
  end if;
  if length(v_telefono) < 8 or length(v_telefono) > 15 then
    raise exception 'WHATSAPP_INVALIDO: escribe un número con código de país'
      using errcode = '22023';
  end if;
  if v_sucursal = '' or length(v_sucursal) > 120 or v_sucursal ~ '[<>]' then
    v_sucursal := 'Casa matriz';
  end if;
  if v_ciudad is not null and (length(v_ciudad) > 120 or v_ciudad ~ '[<>]') then
    raise exception 'CIUDAD_INVALIDA: revisa la ciudad o comuna' using errcode = '22023';
  end if;
  if v_tipo is not null and (length(v_tipo) > 80 or v_tipo ~ '[<>]') then
    raise exception 'TIPO_INVALIDO: revisa el tipo de negocio' using errcode = '22023';
  end if;
  if v_mensaje is not null and (length(v_mensaje) > 1000 or v_mensaje ~ '[<>]') then
    raise exception 'MENSAJE_INVALIDO: revisa el mensaje' using errcode = '22023';
  end if;

  v_identidad := v_email || '|' || v_telefono;
  if public.saas_demo_rate_limit('identidad_hora', v_identidad, 3, 60)
     or public.saas_demo_rate_limit('correo_dia', v_email, 3, 1440) then
    raise exception 'DEMASIADAS_SOLICITUDES: inténtalo más tarde o escríbenos por WhatsApp'
      using errcode = 'P0001';
  end if;

  return query
    select * from public.saas_demo_solicitar(
      v_nombre, v_email, v_telefono, v_negocio, v_sucursal, v_ciudad,
      v_tipo, v_mensaje, p_acepta_privacidad, null
    );
end;
$$;

revoke all on function public.saas_demo_solicitar_revision(
  text, text, text, text, text, text, text, text, boolean, text
) from public, authenticated;
grant execute on function public.saas_demo_solicitar_revision(
  text, text, text, text, text, text, text, text, boolean, text
) to anon;

-- Limpieza conservadora: sólo ventanas cerradas de más de 30 días.
delete from public.saas_demo_rate_limits
 where ventana_inicio < now() - interval '30 days';

-- Comprobaciones manuales sugeridas en staging:
--   select count(*) from public.saas_demo_solicitudes where clave_acceso is not null;
--   select * from public.saas_demo_rate_limits order by actualizado desc limit 20;
-- Esperado: claves persistidas = 0; los límites sólo son visibles para service_role.
-- ============================================================================
