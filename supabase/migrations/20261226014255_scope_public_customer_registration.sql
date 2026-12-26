begin;

-- El alta pública sólo acepta el portal explícitamente habilitado de una
-- sucursal activa, no archivada y perteneciente a un restaurante vigente.
-- El tenant y la sucursal siempre se derivan del slug resuelto en la base.
-- Se retira la firma antigua para que nadie pueda saltarse el consentimiento.
drop function if exists public.pos_cliente_registro_publico(text, text, text, text, boolean, boolean);

create function public.pos_cliente_registro_publico(
  p_slug text,
  p_nombre text,
  p_telefono text,
  p_consentimiento_fidelidad boolean,
  p_email text default '',
  p_newsletter boolean default false,
  p_eventos boolean default false
)
returns table(tokens integer, nombre text)
language plpgsql
security definer
set search_path = pg_catalog, public, extensions, pg_temp
as $function$
declare
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_sucursal uuid;
  v_tenant uuid;
  v_matches integer;
  v_tel text := regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g');
  v_nombre text := left(trim(coalesce(p_nombre, '')), 80);
  v_email text := lower(trim(coalesce(p_email, '')));
  v_cliente public.pos_clientes;
begin
  if p_consentimiento_fidelidad is distinct from true then
    raise exception 'LOYALTY_CONSENT_REQUIRED' using errcode = '42501';
  end if;
  if length(v_slug) > 100 or v_slug !~ '^[a-z0-9]+([_-][a-z0-9]+)*$' then
    raise exception 'Local no disponible' using errcode = '22023';
  end if;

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
    raise exception 'Local no disponible' using errcode = '22023';
  end if;

  select s.id, s.restaurante_id
    into v_sucursal, v_tenant
    from public.saas_sucursales s
    join public.saas_restaurantes r on r.id = s.restaurante_id
   where lower(s.slug) = v_slug
     and s.portal_cliente_habilitado is true
     and s.activa is true
     and coalesce(s.archivada, false) is false
     and coalesce(r.archivada, false) is false
   limit 1;

  if length(v_tel) < 8 or length(v_tel) > 15 then
    raise exception 'Escribe un teléfono válido' using errcode = '22023';
  end if;
  if v_nombre = '' then
    raise exception 'Escribe tu nombre' using errcode = '22023';
  end if;
  if v_email = '' or length(v_email) > 120 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Escribe un correo válido para vincular tu membresía con Google' using errcode = '22023';
  end if;

  -- Una membresía se identifica con el correo Google verificado dentro de
  -- esta sucursal. Evita crear una segunda ficha con el mismo correo/local.
  if exists (
    select 1
      from public.pos_clientes c
     where c.sucursal_id = v_sucursal
       and c.tenant_id = v_tenant
       and lower(btrim(coalesce(c.email, ''))) = v_email
       and c.telefono <> v_tel
  ) then
    raise exception 'Este correo ya está asociado a otra ficha de este local' using errcode = '23505';
  end if;

  -- La clave idempotente del alta es el teléfono dentro de la sucursal.
  -- El upsert no reinicia el saldo de tokens; respeta sólo los opt-ins que el
  -- cliente marca ahora y mantiene los datos acotados al tenant resuelto.
  insert into public.pos_clientes as cliente_actual (
    telefono,
    nombre,
    email,
    consentimiento_fidelidad,
    consentimiento_concurso,
    consentimiento_newsletter,
    consentimiento_eventos,
    consentimiento_version,
    consentimiento_fecha,
    actualizado_en,
    sucursal_id,
    tenant_id,
    ecosistema_tokens
  ) values (
    v_tel,
    v_nombre,
    v_email,
    true,
    false,
    coalesce(p_newsletter, false),
    coalesce(p_eventos, false),
    'ecosistema-v1',
    now(),
    now(),
    v_sucursal,
    v_tenant,
    100
  )
  on conflict (sucursal_id, telefono) do update
    set nombre = excluded.nombre,
        email = excluded.email,
        consentimiento_fidelidad = true,
        consentimiento_newsletter = excluded.consentimiento_newsletter,
        consentimiento_eventos = excluded.consentimiento_eventos,
        consentimiento_version = 'ecosistema-v1',
        consentimiento_fecha = now(),
        actualizado_en = now()
    where cliente_actual.tenant_id = excluded.tenant_id
  returning cliente_actual.* into v_cliente;

  if not found then
    raise exception 'No se pudo actualizar la ficha de este local' using errcode = '23505';
  end if;

  return query select v_cliente.ecosistema_tokens, v_cliente.nombre;
end;
$function$;

revoke all on function public.pos_cliente_registro_publico(text, text, text, boolean, text, boolean, boolean) from public;
grant execute on function public.pos_cliente_registro_publico(text, text, text, boolean, text, boolean, boolean) to anon, authenticated, service_role;

commit;
