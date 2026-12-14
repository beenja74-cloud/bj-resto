-- ============================================================================
-- 102 · Solicitudes de demo confirmadas por WhatsApp
--
-- Nuevo flujo:
--   1) La persona deja sus datos y WhatsApp en /demo.
--   2) La solicitud queda PENDIENTE: no se crea restaurante, prueba ni acceso.
--   3) El equipo confirma desde /equipo, prepara el local y recibe una sola vez
--      el mensaje de WhatsApp con las credenciales para entregar 7 días gratis.
--
-- Seguridad:
--   · No se guardan claves en saas_demo_solicitudes.
--   · La clave la cifra saas_acceso_crear (archivo 89) y sólo vuelve una vez al
--     panel que confirma.
--   · Sólo el equipo del servicio puede listar, confirmar o gestionar pedidos.
--
-- Requiere: 77, 89, 91, 99 y 101. Idempotente.
-- ============================================================================

do $$
declare
  faltan text := '';
begin
  if to_regclass('public.saas_demo_solicitudes') is null then
    faltan := faltan || '99_solicitudes-demo-7-dias.sql (tabla saas_demo_solicitudes); ';
  end if;
  if to_regprocedure('public.saas_acceso_crear(uuid,text,text,public.app_role,text)') is null then
    faltan := faltan || '89_fix-accesos-ambiguo.sql (función saas_acceso_crear); ';
  end if;
  if to_regprocedure('public.saas_es_admin(uuid)') is null then
    faltan := faltan || '77_permisos-y-credenciales.sql / 91_equipo-desarrollo-y-blindaje-comercial.sql (función saas_es_admin); ';
  end if;
  if faltan <> '' then
    raise exception '102 no se puede ejecutar todavía. Dependencias faltantes: % Ejecuta primero las migraciones 70 a 101 en orden; no pegues sólo este archivo.', faltan;
  end if;
end $$;

-- La fecha de inicio/fin sólo existe cuando el equipo confirma la demo.
alter table public.saas_demo_solicitudes
  alter column demo_desde drop not null,
  alter column demo_hasta drop not null,
  alter column estado set default 'pendiente';

alter table public.saas_demo_solicitudes
  add column if not exists confirmado_at timestamptz,
  add column if not exists confirmado_por uuid;

-- Las demos anteriores que ya tenían un local quedan marcadas como confirmadas;
-- las solicitudes antiguas sin local vuelven a la cola de atención.
-- Primero reemplazamos el CHECK antiguo: las instalaciones anteriores sólo
-- conocían estados como `nuevo` y rechazaban `confirmado` durante el UPDATE.
alter table public.saas_demo_solicitudes
  drop constraint if exists saas_demo_solicitudes_estado_check;
update public.saas_demo_solicitudes d
   set estado = case
         when lower(trim(coalesce(d.estado::text, ''))) in
              ('pendiente', 'en_preparacion', 'confirmado', 'contactado', 'convertido', 'descartado')
           then lower(trim(d.estado::text))
         when d.sucursal_id is null then 'pendiente'
         else 'confirmado'
       end::text,
       confirmado_at = case
         when d.sucursal_id is null then d.confirmado_at
         else coalesce(d.confirmado_at, d.actualizado, d.creado)
       end;

alter table public.saas_demo_solicitudes
  add constraint saas_demo_solicitudes_estado_check
  check (estado in (
    'pendiente', 'en_preparacion', 'confirmado', 'contactado', 'convertido', 'descartado'
  ));

-- Las claves antiguas no deben persistir en esta tabla de seguimiento. Las
-- credenciales activas siguen funcionando desde saas_accesos, donde están cifradas.
update public.saas_demo_solicitudes
   set clave_acceso = null
 where clave_acceso is not null;

create index if not exists saas_demo_solicitudes_cola_idx
  on public.saas_demo_solicitudes (estado, creado desc);

/* ── 1 · Solicitud pública: sólo registra una solicitud pendiente ────────── */

drop function if exists public.saas_demo_solicitar(
  text, text, text, text, text, text, text, text, boolean, text
);

create function public.saas_demo_solicitar(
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
set search_path = public
as $$
declare
  v_nombre       text := left(btrim(coalesce(p_nombre, '')), 160);
  v_email        text := lower(left(btrim(coalesce(p_email, '')), 254));
  v_telefono     text := nullif(left(btrim(coalesce(p_telefono, '')), 60), '');
  v_negocio      text := left(btrim(coalesce(p_negocio, '')), 160);
  v_sucursal     text := left(btrim(coalesce(p_sucursal, 'Casa matriz')), 120);
  v_ciudad       text := nullif(left(btrim(coalesce(p_ciudad, '')), 120), '');
  v_tipo         text := nullif(left(btrim(coalesce(p_tipo_negocio, '')), 80), '');
  v_mensaje      text := nullif(left(btrim(coalesce(p_mensaje, '')), 1000), '');
  v_demo_id      uuid;
  v_existente_id uuid;
  v_digitos      text;
begin
  -- Campo trampa contra bots sencillos.
  if nullif(btrim(coalesce(p_honeypot, '')), '') is not null then
    raise exception 'SOLICITUD_INVALIDA' using errcode = '22023';
  end if;
  if not coalesce(p_acepta_privacidad, false) then
    raise exception 'ACEPTA_PRIVACIDAD: debes aceptar el uso de tus datos para contactarte'
      using errcode = '22023';
  end if;
  if length(v_nombre) < 2 then
    raise exception 'NOMBRE_INVALIDO: escribe tu nombre' using errcode = '22023';
  end if;
  if v_email = '' or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'EMAIL_INVALIDO: escribe un correo válido' using errcode = '22023';
  end if;
  if length(v_negocio) < 2 then
    raise exception 'NEGOCIO_INVALIDO: escribe el nombre del restaurante' using errcode = '22023';
  end if;
  v_digitos := regexp_replace(coalesce(v_telefono, ''), '[^0-9]', '', 'g');
  if length(v_digitos) < 8 or length(v_digitos) > 15 then
    raise exception 'WHATSAPP_INVALIDO: escribe un WhatsApp válido con código de país'
      using errcode = '22023';
  end if;
  if v_sucursal = '' then
    v_sucursal := 'Casa matriz';
  end if;

  -- La toma puede pausarse desde el panel sin exponer la configuración completa.
  if exists (
    select 1 from public.saas_demo_config c where c.id and c.activa is false
  ) then
    raise exception 'DEMOS_PAUSADAS: %', coalesce(
      (select c.mensaje from public.saas_demo_config c where c.id),
      'las solicitudes están en pausa; escríbenos y te avisamos al reabrir'
    ) using errcode = '22023';
  end if;

  -- Freno de ráfagas. Una solicitud manual seguirá siendo visible para el equipo.
  if (select count(*) from public.saas_demo_solicitudes d
       where d.creado >= now() - interval '1 hour') >= 5 then
    raise exception 'DEMASIADAS_SOLICITUDES: estamos recibiendo muchas solicitudes; inténtalo en unos minutos'
      using errcode = '22023';
  end if;

  -- Reintentar no crea una segunda cola ni permite descubrir datos de otro cliente.
  select d.id into v_existente_id
    from public.saas_demo_solicitudes d
   where lower(d.email) = v_email
     and d.creado >= now() - interval '30 days'
     and d.estado <> 'descartado'
   order by d.creado desc
   limit 1;

  if v_existente_id is not null then
    return query
      select d.id, v_nombre, v_email, v_negocio, v_sucursal,
             null::uuid, null::uuid, null::text, null::date, null::date,
             'pendiente'::text
        from public.saas_demo_solicitudes d
       where d.id = v_existente_id;
    return;
  end if;

  -- Un correo que ya es cliente no necesita otra demo: el equipo puede ayudarlo.
  if exists (select 1 from public.saas_accesos a where lower(a.correo) = v_email) then
    raise exception 'EMAIL_YA_REGISTRADO: este correo ya tiene un acceso; escríbenos para ayudarte'
      using errcode = '23505';
  end if;

  insert into public.saas_demo_solicitudes as d (
    nombre, email, telefono, negocio, sucursal, ciudad, tipo_negocio, mensaje,
    acepta_privacidad, estado, demo_desde, demo_hasta, restaurante_id, sucursal_id, slug,
    clave_acceso
  ) values (
    v_nombre, v_email, v_telefono, v_negocio, v_sucursal, v_ciudad, v_tipo, v_mensaje,
    true, 'pendiente', null, null, null, null, null, null
  ) returning d.id into v_demo_id;

  return query
    select d.id, d.nombre, d.email, d.negocio, d.sucursal,
           d.restaurante_id, d.sucursal_id, d.slug, d.demo_desde, d.demo_hasta, d.estado
      from public.saas_demo_solicitudes d
     where d.id = v_demo_id;
end;
$$;

revoke all on function public.saas_demo_solicitar(
  text, text, text, text, text, text, text, text, boolean, text
) from public, authenticated;
grant execute on function public.saas_demo_solicitar(
  text, text, text, text, text, text, text, text, boolean, text
) to anon;

-- Nombre explícito para que los frontends actualizados no puedan caer por
-- accidente en una instalación que todavía sólo tiene el flujo antiguo.
drop function if exists public.saas_demo_solicitar_revision(
  text, text, text, text, text, text, text, text, boolean, text
);
create function public.saas_demo_solicitar_revision(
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
language sql
volatile
security invoker
set search_path = public
as $$
  select * from public.saas_demo_solicitar(
    p_nombre, p_email, p_telefono, p_negocio, p_sucursal, p_ciudad,
    p_tipo_negocio, p_mensaje, p_acepta_privacidad, p_honeypot
  );
$$;

revoke all on function public.saas_demo_solicitar_revision(
  text, text, text, text, text, text, text, text, boolean, text
) from public, authenticated;
grant execute on function public.saas_demo_solicitar_revision(
  text, text, text, text, text, text, text, text, boolean, text
) to anon;

/* ── 2 · Resumen y listado privado de la cola ─────────────────────────────── */

drop function if exists public.saas_demo_resumen();
create function public.saas_demo_resumen()
returns table (
  pendientes       integer,
  en_preparacion   integer,
  confirmadas_hoy  integer,
  total            integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.saas_es_admin() then
    raise exception 'PERMISO_DENEGADO: sólo el equipo del servicio puede ver solicitudes'
      using errcode = '42501';
  end if;

  return query
    select
      count(*) filter (where d.estado = 'pendiente')::integer,
      count(*) filter (where d.estado = 'en_preparacion')::integer,
      count(*) filter (where d.confirmado_at::date = current_date)::integer,
      count(*)::integer
    from public.saas_demo_solicitudes d;
end;
$$;

revoke all on function public.saas_demo_resumen() from public, anon;
grant execute on function public.saas_demo_resumen() to authenticated;

drop function if exists public.saas_demo_listar();
create function public.saas_demo_listar()
returns table (
  id                uuid,
  nombre            text,
  email             text,
  telefono          text,
  negocio           text,
  sucursal          text,
  ciudad            text,
  tipo_negocio      text,
  mensaje           text,
  restaurante_id    uuid,
  sucursal_id       uuid,
  slug              text,
  demo_desde        date,
  demo_hasta        date,
  estado            text,
  acceso_activo     boolean,
  confirmado_at     timestamptz,
  creado            timestamptz,
  actualizado       timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.saas_es_admin() then
    raise exception 'PERMISO_DENEGADO: sólo el equipo del servicio puede ver solicitudes'
      using errcode = '42501';
  end if;

  return query
    select d.id, d.nombre, d.email, d.telefono, d.negocio, d.sucursal,
           d.ciudad, d.tipo_negocio, d.mensaje, d.restaurante_id, d.sucursal_id,
           d.slug, d.demo_desde, d.demo_hasta, d.estado,
           coalesce((
             select bool_or(a.activo) from public.saas_accesos a
              where a.sucursal_id = d.sucursal_id
           ), false) as acceso_activo,
           d.confirmado_at, d.creado, d.actualizado
      from public.saas_demo_solicitudes d
     order by case d.estado
       when 'pendiente' then 0
       when 'en_preparacion' then 1
       when 'confirmado' then 2
       when 'contactado' then 3
       when 'convertido' then 4
       else 5
     end, d.creado desc;
end;
$$;

revoke all on function public.saas_demo_listar() from public, anon;
grant execute on function public.saas_demo_listar() to authenticated;

/* ── 3 · Confirmar: provisiona y devuelve la clave sólo una vez ─────────── */

drop function if exists public.saas_demo_confirmar(uuid, integer);
create function public.saas_demo_confirmar(p_id uuid, p_dias integer default 7)
returns table (
  id           uuid,
  correo       text,
  clave        text,
  nombre       text,
  negocio      text,
  sucursal     text,
  telefono     text,
  slug         text,
  demo_desde   date,
  demo_hasta   date,
  estado       text
)
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_demo       public.saas_demo_solicitudes%rowtype;
  v_rest_id    uuid;
  v_suc_id     uuid;
  v_cat_id     uuid;
  v_sec_id     uuid;
  v_prefijo    text;
  v_slug       text;
  v_clave      text;
  v_dias       integer := greatest(1, least(90, coalesce(p_dias, 7)));
  v_cat        jsonb;
  v_item       jsonb;
  v_carta      jsonb := $json$
    [
      {"cat":"Para comenzar","sort":1,"station":"cocina","items":[
        {"name":"Tabla para compartir","price":8900},
        {"name":"Empanadas de la casa","price":5900}
      ]},
      {"cat":"Favoritos","sort":2,"station":"cocina","items":[
        {"name":"Hamburguesa BJ","price":10900},
        {"name":"Pasta de la casa","price":9900},
        {"name":"Ensalada fresca","price":7900}
      ]},
      {"cat":"Bebidas","sort":3,"station":"barra","items":[
        {"name":"Limonada natural","price":3900},
        {"name":"Bebida en lata","price":2500},
        {"name":"Café de la casa","price":2900}
      ]}
    ]
  $json$;
begin
  if not public.saas_es_admin() then
    raise exception 'PERMISO_DENEGADO: sólo el equipo del servicio puede confirmar demos'
      using errcode = '42501';
  end if;

  select d.* into v_demo
    from public.saas_demo_solicitudes d
   where d.id = p_id
   for update;

  if not found then
    raise exception 'SOLICITUD_NO_ENCONTRADA: esta solicitud no existe' using errcode = '22023';
  end if;
  if v_demo.sucursal_id is not null or v_demo.estado in ('confirmado', 'contactado', 'convertido') then
    raise exception 'DEMO_YA_CONFIRMADA: esta solicitud ya tiene un local; genera una nueva clave desde Equipo y accesos si hace falta'
      using errcode = '22023';
  end if;
  if v_demo.estado = 'descartado' then
    raise exception 'SOLICITUD_DESCARTADA: reactívala antes de confirmar' using errcode = '22023';
  end if;
  if exists (select 1 from public.saas_accesos a where lower(a.correo) = lower(v_demo.email)) then
    raise exception 'EMAIL_YA_REGISTRADO: ese correo ya tiene un acceso; revisa el panel de credenciales'
      using errcode = '23505';
  end if;

  v_slug := lower(regexp_replace(
    translate(v_demo.negocio, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN'),
    '[^a-zA-Z0-9]+', '-', 'g'
  ));
  v_slug := trim(both '-' from v_slug);
  v_slug := left(coalesce(nullif(v_slug, ''), 'restaurante'), 42);
  v_slug := v_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  v_prefijo := 'D' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  insert into public.saas_restaurantes (nombre, contacto, telefono)
  values (v_demo.negocio, v_demo.email, v_demo.telefono)
  returning id into v_rest_id;

  insert into public.saas_sucursales (
    restaurante_id, nombre, slug, precio_dia, activa, notas
  ) values (
    v_rest_id, v_demo.sucursal, v_slug, 0, true,
    'Demo gratuita de ' || v_dias || ' días confirmada por el equipo para ' || v_demo.nombre
  ) returning id into v_suc_id;

  insert into public.saas_dias (sucursal_id, fecha, origen, monto, nota)
  select v_suc_id, current_date + n, 'prueba', 0,
         'Demo gratuita de ' || v_dias || ' días confirmada por el equipo'
    from generate_series(0, v_dias - 1) as n
  on conflict (sucursal_id, fecha) do nothing;

  insert into public.carta_theme (sucursal_id)
  values (v_suc_id)
  on conflict (sucursal_id) do nothing;

  for v_cat in select value from jsonb_array_elements(v_carta) loop
    insert into public.menu_categories (name, sort, sucursal_id)
    values (v_cat->>'cat', (v_cat->>'sort')::integer, v_suc_id)
    returning id into v_cat_id;

    for v_item in select value from jsonb_array_elements(v_cat->'items') loop
      insert into public.menu_items (name, category_id, price, station, available, sucursal_id)
      values (
        v_item->>'name', v_cat_id, (v_item->>'price')::integer,
        v_cat->>'station', true, v_suc_id
      );
    end loop;
  end loop;

  insert into public.sections (name, sort, sucursal_id)
  values ('Salón', 1, v_suc_id)
  returning id into v_sec_id;

  insert into public.restaurant_tables (code, section_id, seats, sucursal_id)
  values
    (v_prefijo || '-1', v_sec_id, 2, v_suc_id),
    (v_prefijo || '-2', v_sec_id, 4, v_suc_id),
    (v_prefijo || '-3', v_sec_id, 4, v_suc_id),
    (v_prefijo || '-4', v_sec_id, 6, v_suc_id);

  -- saas_acceso_crear cifra la clave y sólo la devuelve en esta llamada.
  select a.clave into v_clave
    from public.saas_acceso_crear(
      v_suc_id,
      v_demo.email,
      null,
      'admin',
      'Credencial de demo confirmada por WhatsApp'
    ) as a;

  update public.saas_demo_solicitudes as d
     set restaurante_id = v_rest_id,
         sucursal_id = v_suc_id,
         slug = v_slug,
         clave_acceso = null,
         demo_desde = current_date,
         demo_hasta = current_date + (v_dias - 1),
         estado = 'confirmado',
         confirmado_at = now(),
         confirmado_por = auth.uid(),
         actualizado = now()
   where d.id = p_id;

  return query
    select d.id, d.email, v_clave, d.nombre, d.negocio, d.sucursal, d.telefono,
           d.slug, d.demo_desde, d.demo_hasta, d.estado
      from public.saas_demo_solicitudes d
     where d.id = p_id;
end;
$$;

revoke all on function public.saas_demo_confirmar(uuid, integer) from public, anon;
grant execute on function public.saas_demo_confirmar(uuid, integer) to authenticated;

/* ── 4 · Gestión de estado sin saltarse la confirmación ───────────────────── */

drop function if exists public.saas_demo_estado(uuid, text);
create function public.saas_demo_estado(p_id uuid, p_estado text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_actual text;
begin
  if not public.saas_es_admin() then
    raise exception 'PERMISO_DENEGADO: sólo el equipo del servicio puede cambiar solicitudes'
      using errcode = '42501';
  end if;
  if p_estado not in ('pendiente', 'en_preparacion', 'contactado', 'convertido', 'descartado') then
    raise exception 'ESTADO_INVALIDO: usa pendiente, en_preparacion, contactado, convertido o descartado'
      using errcode = '22023';
  end if;

  select d.estado into v_actual from public.saas_demo_solicitudes d where d.id = p_id for update;
  if v_actual is null then
    raise exception 'SOLICITUD_NO_ENCONTRADA: esta solicitud no existe' using errcode = '22023';
  end if;
  if p_estado = 'pendiente' and v_actual in ('confirmado', 'contactado', 'convertido') then
    raise exception 'ESTADO_INVALIDO: una demo confirmada no puede volver a pendiente'
      using errcode = '22023';
  end if;

  update public.saas_demo_solicitudes d
     set estado = p_estado, actualizado = now()
   where d.id = p_id;
end;
$$;

revoke all on function public.saas_demo_estado(uuid, text) from public, anon;
grant execute on function public.saas_demo_estado(uuid, text) to authenticated;

-- Verificación manual recomendada (la clave no debe almacenarse):
--   select * from public.saas_demo_resumen();
--   select nombre, negocio, estado, demo_desde, demo_hasta, clave_acceso
--     from public.saas_demo_solicitudes order by creado desc;
--   select count(*) as claves_en_texto from public.saas_demo_solicitudes
--     where coalesce(clave_acceso, '') <> '';  -- esperado: 0
