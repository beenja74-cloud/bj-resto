-- Continuidad post-demo: encuesta, comprobante privado, revisión administrativa y renovación manual.
-- El cliente nunca puede leer la tabla directamente ni activar el servicio al subir el comprobante.

create or replace function public.pos_expire_demo_restaurants(p_now date default current_date)
returns integer
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_count integer := 0;
  r record;
begin
  for r in
    select d.id, d.sucursal_id
      from public.saas_demo_solicitudes d
      join public.saas_sucursales s on s.id = d.sucursal_id
     where d.sucursal_id is not null
       and d.demo_hasta is not null
       and d.demo_hasta < p_now
       and d.estado in ('confirmada', 'aprobada', 'activa', 'confirmado')
       and s.activa = true
  loop
    update public.saas_sucursales
       set activa = false, notas = left(concat_ws(' | ', notas, 'Demo expirada automáticamente'), 1000)
     where id = r.sucursal_id and activa = true;
    update public.saas_accesos
       set activo = false
     where sucursal_id = r.sucursal_id and activo = true;
    update public.saas_demo_solicitudes
       set estado = 'vencida', actualizado = now(), motivo = 'Vencimiento automático de demo'
     where id = r.id;
    perform public.pos_outbox_enqueue(
      r.sucursal_id, 'demo.vencida', 'demo', r.id,
      'demo-expirada:' || r.id::text,
      jsonb_build_object('demo_id', r.id, 'sucursal_id', r.sucursal_id)
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.pos_expire_demo_restaurants(date) from public, anon, authenticated;
grant execute on function public.pos_expire_demo_restaurants(date) to service_role;

create table if not exists public.saas_demo_continuidad (
  id uuid primary key default gen_random_uuid(),
  demo_id uuid not null unique references public.saas_demo_solicitudes(id) on delete cascade,
  token_hash bytea not null,
  ticket_creado_at timestamptz not null default now(),
  mejoras text,
  precio_mensual_clp integer check (precio_mensual_clp is null or precio_mensual_clp between 0 and 10000000),
  recomendacion smallint check (recomendacion is null or recomendacion between 0 and 10),
  facilidad smallint check (facilidad is null or facilidad between 1 and 5),
  plan text,
  comprobante_nombre text,
  comprobante_mime text,
  comprobante_bytes bytea,
  acepta_privacidad boolean,
  enviado_at timestamptz,
  revision_estado text not null default 'pendiente' check (revision_estado in ('pendiente', 'aprobada', 'rechazada')),
  revisado_at timestamptz,
  revisado_por uuid,
  creado_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now(),
  constraint saas_demo_continuidad_receipt_size check (comprobante_bytes is null or octet_length(comprobante_bytes) <= 2097152),
  constraint saas_demo_continuidad_receipt_pair check (
    (comprobante_bytes is null and comprobante_mime is null and comprobante_nombre is null)
    or (comprobante_bytes is not null and comprobante_mime is not null and comprobante_nombre is not null)
  )
);

alter table public.saas_demo_continuidad enable row level security;
revoke all on table public.saas_demo_continuidad from public, anon, authenticated;
grant all on table public.saas_demo_continuidad to service_role;

-- Guarda sólo los datos de transferencia expresamente facilitados por el titular.
-- Conserva WhatsApp e instrucciones previamente mantenidos por el equipo.
insert into public.saas_continuidad_config
  (id, titular, banco, tipo_cuenta, numero_cuenta, rut_titular, correo, actualizado_at)
values
  (true, 'Benjamín René Obed González Medina', 'Mercado Pago', 'Cuenta Vista', '1047904829', '197160551', 'sativomusic@icloud.com', now())
on conflict (id) do update set
  titular = excluded.titular,
  banco = excluded.banco,
  tipo_cuenta = excluded.tipo_cuenta,
  numero_cuenta = excluded.numero_cuenta,
  rut_titular = excluded.rut_titular,
  correo = excluded.correo,
  actualizado_at = now();

create or replace function public.saas_demo_continuidad_ticket_crear(p_demo_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_token text;
begin
  if not coalesce(public.saas_es_admin(), false) then
    raise exception 'PERMISO_DENEGADO' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.saas_demo_solicitudes d
     where d.id = p_demo_id and d.sucursal_id is not null and d.demo_hasta is not null
  ) then
    raise exception 'DEMO_NO_VALIDA' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.saas_demo_continuidad c
     where c.demo_id = p_demo_id and c.enviado_at is not null
  ) then
    raise exception 'ENCUESTA_YA_ENVIADA' using errcode = '23505';
  end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.saas_demo_continuidad(demo_id, token_hash)
  values (p_demo_id, extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'))
  on conflict (demo_id) do update
    set token_hash = excluded.token_hash,
        ticket_creado_at = now(),
        mejoras = null, precio_mensual_clp = null, recomendacion = null,
        facilidad = null, plan = null, comprobante_nombre = null,
        comprobante_mime = null, comprobante_bytes = null,
        acepta_privacidad = null, enviado_at = null,
        revision_estado = 'pendiente', revisado_at = null, revisado_por = null,
        actualizado_at = now();
  return v_token;
end;
$$;

create or replace function public.saas_demo_continuidad_estado(p_token text)
returns table(negocio text, demo_hasta date, expirado boolean, enviado boolean, transferencia jsonb)
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_row record;
  v_config jsonb;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'TICKET_INVALIDO' using errcode = '22023';
  end if;
  select d.negocio, d.demo_hasta,
         (d.demo_hasta < current_date) as es_expirado,
         (c.enviado_at is not null) as ya_enviado
    into v_row
    from public.saas_demo_continuidad c
    join public.saas_demo_solicitudes d on d.id = c.demo_id
   where c.token_hash = extensions.digest(convert_to(p_token, 'UTF8'), 'sha256')
     and c.ticket_creado_at <= now()
     and c.ticket_creado_at::date >= d.demo_hasta - 90
     and d.demo_hasta >= current_date - 90;
  if not found then raise exception 'TICKET_INVALIDO_O_EXPIRADO' using errcode = '22023'; end if;

  transferencia := null;
  if v_row.es_expirado then
    select to_jsonb(c) into v_config
      from public.saas_continuidad_config c
     where c.id = true
     limit 1;
    -- Proyectar sólo los datos bancarios autorizados; nunca retornar la fila completa.
    transferencia := jsonb_strip_nulls(jsonb_build_object(
      'titular', v_config->>'titular',
      'rut_titular', v_config->>'rut_titular',
      'banco', v_config->>'banco',
      'tipo_cuenta', v_config->>'tipo_cuenta',
      'numero_cuenta', v_config->>'numero_cuenta',
      'correo', v_config->>'correo',
      'instrucciones', v_config->>'instrucciones'
    ));
  end if;
  negocio := v_row.negocio;
  demo_hasta := v_row.demo_hasta;
  expirado := v_row.es_expirado;
  enviado := v_row.ya_enviado;
  return next;
end;
$$;

create or replace function public.saas_demo_continuidad_enviar(
  p_token text,
  p_mejoras text,
  p_precio_mensual integer,
  p_recomendacion integer,
  p_facilidad integer,
  p_plan text,
  p_comprobante_nombre text,
  p_comprobante_mime text,
  p_comprobante_base64 text,
  p_acepta_privacidad boolean
)
returns boolean
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_demo_id uuid;
  v_hasta date;
  v_bytes bytea;
  v_nombre text;
  v_mime text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'TICKET_INVALIDO' using errcode = '22023';
  end if;
  if not coalesce(p_acepta_privacidad, false) then
    raise exception 'CONSENTIMIENTO_REQUERIDO' using errcode = '22023';
  end if;
  if p_precio_mensual is null or p_precio_mensual < 0 or p_precio_mensual > 10000000
     or p_recomendacion is null or p_recomendacion not between 0 and 10
     or p_facilidad is null or p_facilidad not between 1 and 5 then
    raise exception 'RESPUESTAS_INVALIDAS' using errcode = '22023';
  end if;
  if p_plan is null or p_plan not in ('basico', 'full', 'no_se') then
    raise exception 'PLAN_INVALIDO' using errcode = '22023';
  end if;
  if length(coalesce(p_mejoras, '')) > 4000 then
    raise exception 'TEXTO_DEMASIADO_LARGO' using errcode = '22023';
  end if;
  if p_comprobante_base64 is null or p_comprobante_nombre is null or p_comprobante_mime is null then
    raise exception 'COMPROBANTE_REQUERIDO' using errcode = '22023';
  end if;
  v_mime := lower(p_comprobante_mime);
  if v_mime not in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp') then
    raise exception 'TIPO_COMPROBANTE_INVALIDO' using errcode = '22023';
  end if;
  if length(p_comprobante_base64) > 2796204 then
    raise exception 'COMPROBANTE_DEMASIADO_GRANDE' using errcode = '22023';
  end if;
  begin
    v_bytes := decode(p_comprobante_base64, 'base64');
  exception when others then
    raise exception 'COMPROBANTE_BASE64_INVALIDO' using errcode = '22023';
  end;
  if octet_length(v_bytes) = 0 or octet_length(v_bytes) > 2097152 then
    raise exception 'COMPROBANTE_DEMASIADO_GRANDE' using errcode = '22023';
  end if;
  v_nombre := regexp_replace(left(p_comprobante_nombre, 200), '[^A-Za-z0-9._ -]', '_', 'g');
  v_nombre := regexp_replace(v_nombre, '[. ]+$', '', 'g');
  if v_nombre = '' then raise exception 'NOMBRE_COMPROBANTE_INVALIDO' using errcode = '22023'; end if;

  select d.id, d.demo_hasta into v_demo_id, v_hasta
    from public.saas_demo_continuidad c
    join public.saas_demo_solicitudes d on d.id = c.demo_id
   where c.token_hash = extensions.digest(convert_to(p_token, 'UTF8'), 'sha256')
     and c.ticket_creado_at >= now() - interval '180 days'
     and d.demo_hasta >= current_date - 90
   for update of c;
  if not found then raise exception 'TICKET_INVALIDO_O_EXPIRADO' using errcode = '22023'; end if;
  if v_hasta >= current_date then raise exception 'DEMO_AUN_VIGENTE' using errcode = '22023'; end if;

  update public.saas_demo_continuidad c
     set mejoras = nullif(left(btrim(coalesce(p_mejoras, '')), 4000), ''),
         precio_mensual_clp = p_precio_mensual,
         recomendacion = p_recomendacion::smallint,
         facilidad = p_facilidad::smallint,
         plan = p_plan,
         comprobante_nombre = v_nombre,
         comprobante_mime = v_mime,
         comprobante_bytes = v_bytes,
         acepta_privacidad = true,
         enviado_at = now(),
         actualizado_at = now()
   where c.demo_id = v_demo_id and c.enviado_at is null;
  if not found then raise exception 'ENCUESTA_YA_ENVIADA' using errcode = '23505'; end if;
  return true;
end;
$$;

-- Las listas sólo exponen campos de revisión, nunca bytes del comprobante.
create or replace function public.saas_demo_continuidad_listar()
returns table(
  demo_id uuid, negocio text, plan text, mejoras text, precio_mensual_clp integer,
  recomendacion smallint, facilidad smallint, comprobante_nombre text, enviado_at timestamptz,
  revision_estado text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not coalesce(public.saas_es_admin(), false) then
    raise exception 'PERMISO_DENEGADO' using errcode = '42501';
  end if;
  return query
    select c.demo_id, d.negocio, c.plan, c.mejoras, c.precio_mensual_clp,
           c.recomendacion, c.facilidad, c.comprobante_nombre, c.enviado_at, c.revision_estado
      from public.saas_demo_continuidad c
      join public.saas_demo_solicitudes d on d.id = c.demo_id
     where c.enviado_at is not null
     order by case c.revision_estado when 'pendiente' then 0 else 1 end, c.enviado_at desc
     limit 500;
end;
$$;

create or replace function public.saas_demo_continuidad_comprobante(p_demo_id uuid)
returns table(nombre text, mime text, contenido_base64 text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not coalesce(public.saas_es_admin(), false) then
    raise exception 'PERMISO_DENEGADO' using errcode = '42501';
  end if;
  return query
    select c.comprobante_nombre, c.comprobante_mime, encode(c.comprobante_bytes, 'base64')
      from public.saas_demo_continuidad c
     where c.demo_id = p_demo_id and c.enviado_at is not null and c.comprobante_bytes is not null
     limit 1;
end;
$$;

-- Aprobar implica validar el pago fuera de línea, renovar 30 días, fijar el plan,
-- reactivar sucursal/accesos y registrar el total mensual con IVA en saas_dias.
-- Ninguna de estas acciones ocurre al cargar el comprobante.
create or replace function public.saas_demo_continuidad_revisar(p_demo_id uuid, p_aprobar boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_row record;
  v_total integer;
  v_dia_base integer;
  v_inicio date;
  v_views text[];
begin
  if not coalesce(public.saas_es_admin(), false) then
    raise exception 'PERMISO_DENEGADO' using errcode = '42501';
  end if;
  select c.demo_id, c.plan, c.revision_estado, c.comprobante_bytes is not null as tiene_comprobante,
         d.sucursal_id, d.estado, s.restaurante_id
    into v_row
    from public.saas_demo_continuidad c
    join public.saas_demo_solicitudes d on d.id = c.demo_id
    join public.saas_sucursales s on s.id = d.sucursal_id
   where c.demo_id = p_demo_id and c.enviado_at is not null
   for update of c, d;
  if not found or not v_row.tiene_comprobante then
    raise exception 'SOLICITUD_O_COMPROBANTE_NO_ENCONTRADO' using errcode = '22023';
  end if;
  if v_row.revision_estado <> 'pendiente' then
    raise exception 'SOLICITUD_YA_REVISADA' using errcode = '23505';
  end if;

  if not coalesce(p_aprobar, false) then
    update public.saas_demo_continuidad
       set revision_estado = 'rechazada', revisado_at = now(), revisado_por = auth.uid(), actualizado_at = now()
     where demo_id = p_demo_id;
    return true;
  end if;
  if v_row.plan not in ('basico', 'full') then
    raise exception 'PLAN_DEBE_CONFIRMARSE_ANTES_DE_APROBAR' using errcode = '22023';
  end if;
  if v_row.sucursal_id is null or v_row.estado not in ('vencida', 'confirmado') then
    raise exception 'DEMO_NO_DISPONIBLE_PARA_CONTINUIDAD' using errcode = '22023';
  end if;

  v_total := case v_row.plan when 'basico' then 15192 else 41245 end;
  v_dia_base := case v_row.plan when 'basico' then 506 else 1375 end;
  v_views := case when v_row.plan = 'basico' then array['carta']::text[] else
    array['mesas','caja','caja_propia','cocina','inventario','inventario_ver','menu','carta','propinas','premios','cortes','dashboard','finanzas_sucursal','impresoras','logs']::text[] end;
  select greatest(current_date, coalesce(max(fecha) + 1, current_date)) into v_inicio
    from public.saas_dias where sucursal_id = v_row.sucursal_id;

  update public.saas_sucursales
     set activa = true, precio_dia = v_dia_base, plan = v_row.plan, vistas_plan = v_views,
         notas = left(concat_ws(' | ', notas, 'Continuidad aprobada: plan ' || v_row.plan || ', 30 días'), 1000)
   where id = v_row.sucursal_id;
  update public.saas_accesos set activo = true where sucursal_id = v_row.sucursal_id;
  insert into public.saas_dias (sucursal_id, fecha, origen, monto, nota, tenant_id)
  select v_row.sucursal_id, v_inicio + g.n, 'pago',
         (v_total / 30) + case when g.n < (v_total % 30) then 1 else 0 end,
         'Continuidad mensual aprobada · plan ' || v_row.plan || ' · comprobante revisado',
         v_row.restaurante_id
    from generate_series(0, 29) as g(n)
  on conflict (sucursal_id, fecha) do nothing;
  update public.saas_demo_solicitudes
     set estado = 'convertido', actualizado = now(), motivo = 'Continuidad aprobada tras validar transferencia'
   where id = p_demo_id;
  update public.saas_demo_continuidad
     set revision_estado = 'aprobada', revisado_at = now(), revisado_por = auth.uid(), actualizado_at = now()
   where demo_id = p_demo_id;
  return true;
end;
$$;

revoke all on function public.saas_demo_continuidad_ticket_crear(uuid) from public, anon;
grant execute on function public.saas_demo_continuidad_ticket_crear(uuid) to authenticated;
revoke all on function public.saas_demo_continuidad_estado(text) from public;
grant execute on function public.saas_demo_continuidad_estado(text) to anon, authenticated;
revoke all on function public.saas_demo_continuidad_enviar(text,text,integer,integer,integer,text,text,text,text,boolean) from public;
grant execute on function public.saas_demo_continuidad_enviar(text,text,integer,integer,integer,text,text,text,text,boolean) to anon, authenticated;
revoke all on function public.saas_demo_continuidad_listar() from public, anon;
grant execute on function public.saas_demo_continuidad_listar() to authenticated;
revoke all on function public.saas_demo_continuidad_comprobante(uuid) from public, anon;
grant execute on function public.saas_demo_continuidad_comprobante(uuid) to authenticated;
revoke all on function public.saas_demo_continuidad_revisar(uuid,boolean) from public, anon;
grant execute on function public.saas_demo_continuidad_revisar(uuid,boolean) to authenticated;
