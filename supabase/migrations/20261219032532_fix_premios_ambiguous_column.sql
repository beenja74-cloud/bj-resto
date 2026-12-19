-- Endurece la frontera de sucursal y corrige la ambigüedad de los OUT params
-- (codigo, premio, descuento) de las RPC de premios.
-- No amplía grants. El superadmin de plataforma conserva acceso explícito;
-- el header por sí solo no concede acceso a una sucursal.
begin;

create or replace function public.pos_actor_sucursal()
returns uuid language plpgsql stable security definer
set search_path = public, extensions, pg_temp
as $function$
declare v_session record; v_sucursal uuid; v_slug text;
begin
  begin
    select * into v_session from public.pos_try_session(public.pos_request_token());
    if found and v_session.staff_id is not null then
      select s.sucursal_id into v_sucursal from public.staff s where s.id = v_session.staff_id;
      if v_sucursal is not null then return v_sucursal; end if;
    end if;
  exception when others then v_sucursal := null;
  end;
  if auth.uid() is not null then
    select u.sucursal_id into v_sucursal from public.saas_usuario_sucursal u where u.user_id = auth.uid();
    if v_sucursal is not null then return v_sucursal; end if;
    v_slug := public.pos_request_sucursal();
    if v_slug is not null then
      select s.id into v_sucursal from public.saas_sucursales s where s.slug = v_slug limit 1;
      if v_sucursal is not null and (public.saas_es_superadmin(auth.uid()) or public.saas_puede_administrar_sucursal(v_sucursal, auth.uid())) then return v_sucursal; end if;
    end if;
  end if;
  return (select c.sucursal_id from public.saas_config c where c.id);
end;
$function$;

create or replace function public.pos_pertenece_a_sucursal(p_sucursal uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp
as $function$
  select p_sucursal is not null and (
    p_sucursal = public.pos_actor_sucursal()
    or (auth.uid() is not null and public.saas_puede_administrar_sucursal(p_sucursal, auth.uid()))
    or (auth.uid() is not null and public.saas_es_superadmin(auth.uid()))
  )
$function$;

create or replace function public.tenant_rls_can_access(p_sucursal_id uuid)
returns boolean language sql stable security definer set search_path = public, extensions, pg_temp
as $function$ select p_sucursal_id is not null and public.pos_pertenece_a_sucursal(p_sucursal_id) $function$;

-- Todas las RPC POS que usan estos helpers heredan esta validación central.
create or replace function public.pos_authorize(p_token text, p_action text)
returns table(staff_id uuid, name text, role public.app_role, views text[])
language plpgsql stable security definer set search_path = public, extensions, pg_temp
as $function$
declare v record;
begin
  select * into v from public.pos_actor(p_token);
  if not public.pos_can(v.role, v.views, p_action) then raise exception 'PERMISO_DENEGADO: %', p_action using errcode='42501'; end if;
  if not public.pos_pertenece_a_sucursal(public.pos_sucursal_actual()) then raise exception 'SUCURSAL_NO_AUTORIZADA' using errcode='42501'; end if;
  staff_id:=v.staff_id; name:=v.name; role:=v.role; views:=v.views; return next;
end;
$function$;

create or replace function public.pos_session_can_view(p_view text)
returns boolean language plpgsql stable security definer set search_path = public, extensions, pg_temp
as $function$
declare v record; v_view text := case when p_view='finanzas' then 'finanzas_sucursal' else p_view end;
begin
  if not public.pos_pertenece_a_sucursal(public.pos_sucursal_actual()) then return false; end if;
  select * into v from public.pos_try_session(public.pos_request_token());
  if found then
    if v.role='admin' then return true; end if;
    if v_view=any(coalesce(v.views,'{}')) then return true; end if;
    if v_view='finanzas_sucursal' and 'finanzas'=any(coalesce(v.views,'{}')) then return true; end if;
  end if;
  return public.pos_puede_editar_salon();
end;
$function$;

-- Helper transitorio: cada reemplazo exige encontrar el fragmento auditado;
-- ante cualquier diferencia aborta la migración completa (fail closed).
create function private.pos_tenant_patch(p_signature text, p_pairs jsonb)
returns void language plpgsql security definer set search_path=pg_catalog,public
as $patch$
declare v_definition text:=pg_get_functiondef(to_regprocedure(p_signature)); v_pair jsonb; v_old text;
begin
  if v_definition is null then raise exception 'No existe la RPC requerida: %',p_signature; end if;
  for v_pair in select value from jsonb_array_elements(p_pairs) loop
    v_old:=v_pair->>0;
    if position(v_old in v_definition)=0 then raise exception 'No se encontró el fragmento esperado en %; se cancela la migración',p_signature; end if;
    v_definition:=replace(v_definition,v_old,v_pair->>1);
  end loop;
  execute v_definition;
end;
$patch$;
revoke all on function private.pos_tenant_patch(text,jsonb) from public,anon,authenticated;

do $scope$
begin
  -- Checkout normal: idempotencia, mesa y pedido de la misma sucursal;
  -- efectivo sólo con sesión abierta en esa sucursal.
  perform private.pos_tenant_patch('public.pos_checkout(text,uuid,text,integer,integer,integer,jsonb,integer,text,text)',jsonb_build_array(
    jsonb_build_array($o$where idempotency_key = p_idempotency_key;$o$,$n$where idempotency_key = p_idempotency_key and sucursal_id = public.pos_actor_sucursal();$n$),
    jsonb_build_array($o$if not found then raise exception 'Mesa no encontrada'; end if;$o$,$n$if not found then raise exception 'Mesa no encontrada'; end if;
  if not public.pos_pertenece_a_sucursal(v_table.sucursal_id) then raise exception 'SUCURSAL_NO_AUTORIZADA' using errcode='42501'; end if;$n$),
    jsonb_build_array($o$where table_id = p_table_id and status = 'abierta'$o$,$n$where table_id = p_table_id and sucursal_id = v_table.sucursal_id and status = 'abierta'$n$),
    jsonb_build_array($o$select id into v_session_id from public.cash_sessions where status = 'abierta' and sucursal_id = v_table.sucursal_id order by opened_at desc limit 1;$o$,$n$select id into v_session_id from public.cash_sessions where status = 'abierta' and sucursal_id = v_table.sucursal_id order by opened_at desc limit 1;
  if v_cash_total > 0 and v_session_id is null then raise exception 'CAJA_CERRADA_SIN_TURNO: abre una caja en esta sucursal antes de cobrar en efectivo'; end if;$n$)
  ));

  -- Checkout offline nunca acepta una caja de otra sucursal ni busca una caja global.
  perform private.pos_tenant_patch('public.pos_checkout_offline(text,uuid,text,integer,integer,integer,jsonb,integer,text,text,integer,uuid,timestamp with time zone)',jsonb_build_array(
    jsonb_build_array($o$from public.payments where idempotency_key=p_idempotency_key;$o$,$n$from public.payments where idempotency_key=p_idempotency_key and sucursal_id=public.pos_actor_sucursal();$n$),
    jsonb_build_array($o$select * into v_table from public.restaurant_tables where id=p_table_id for update; if not found then raise exception 'Mesa no encontrada'; end if;$o$,$n$select * into v_table from public.restaurant_tables where id=p_table_id for update; if not found then raise exception 'Mesa no encontrada'; end if; if not public.pos_pertenece_a_sucursal(v_table.sucursal_id) then raise exception 'SUCURSAL_NO_AUTORIZADA' using errcode='42501'; end if;$n$),
    jsonb_build_array($o$where table_id=p_table_id and status in ('abierta','pagada')$o$,$n$where table_id=p_table_id and sucursal_id=v_table.sucursal_id and status in ('abierta','pagada')$n$),
    jsonb_build_array($o$if p_cash_session_id is not null and exists(select 1 from public.cash_sessions where id=p_cash_session_id) then v_session_id=p_cash_session_id; else select id into v_session_id from public.cash_sessions where status='abierta' order by opened_at desc limit 1; if p_cash_session_id is not null then v_note=concat_ws(' | ',v_note,'REVISAR: la caja de origen del cobro sin conexión ya no existe'); end if; end if;$o$,$n$if p_cash_session_id is not null then
   select id into v_session_id from public.cash_sessions where id=p_cash_session_id and sucursal_id=v_table.sucursal_id and status='abierta';
   if not found and v_cash_total>0 then raise exception 'CAJA_CERRADA_SIN_TURNO: la caja de origen no está abierta en esta sucursal'; end if;
 elsif v_cash_total>0 then
   select id into v_session_id from public.cash_sessions where status='abierta' and sucursal_id=v_table.sucursal_id order by opened_at desc limit 1;
 end if;
 if v_cash_total>0 and v_session_id is null then raise exception 'CAJA_CERRADA_SIN_TURNO: abre una caja en esta sucursal antes de sincronizar el cobro en efectivo'; end if;$n$),
  ));

  -- Caja/movimientos: clave idempotente y session_id quedan acotados por sucursal.
  perform private.pos_tenant_patch('public.pos_open_cash_session(text,integer,text)',jsonb_build_array(jsonb_build_array($o$from public.cash_sessions where client_key = p_client_key;$o$,$n$from public.cash_sessions where client_key = p_client_key and sucursal_id = public.pos_actor_sucursal();$n$)));
  perform private.pos_tenant_patch('public.pos_close_cash_session(text,uuid,integer,integer,integer,text,integer,text)',jsonb_build_array(
    jsonb_build_array($o$from public.cash_sessions where close_key = p_client_key;$o$,$n$from public.cash_sessions where close_key = p_client_key and sucursal_id = public.pos_actor_sucursal();$n$),
    jsonb_build_array($o$from public.cash_sessions where id = p_session_id for update;$o$,$n$from public.cash_sessions where id = p_session_id and sucursal_id = public.pos_actor_sucursal() for update;$n$),
    jsonb_build_array($o$where id = p_session_id returning * into v_session;$o$,$n$where id = p_session_id and sucursal_id = public.pos_actor_sucursal() returning * into v_session;$n$)
  ));
  perform private.pos_tenant_patch('public.pos_cash_movement(text,uuid,text,integer,text,text,text,text,text)',jsonb_build_array(
    jsonb_build_array($o$from public.cash_movements where client_key = p_client_key;$o$,$n$from public.cash_movements where client_key = p_client_key and sucursal_id = public.pos_actor_sucursal();$n$),
    jsonb_build_array($o$from public.cash_sessions where id = p_session_id;$o$,$n$from public.cash_sessions where id = p_session_id and sucursal_id = public.pos_actor_sucursal();$n$)
  ));

  -- RPC clientes de caja: sólo leen/escriben clientes y visitas del branch activo.
  perform private.pos_tenant_patch('public.pos_cliente_canjear(uuid,text)',jsonb_build_array(
    jsonb_build_array($o$where c.id = p_cliente_id;$o$,$n$where c.id = p_cliente_id and c.sucursal_id=public.pos_sucursal_actual();$n$),
    jsonb_build_array($o$where id = p_cliente_id
  returning pos_clientes.sellos, pos_clientes.premios into v_sellos, v_premios;$o$,$n$where id = p_cliente_id and sucursal_id=public.pos_sucursal_actual()
  returning pos_clientes.sellos, pos_clientes.premios into v_sellos, v_premios;$n$)
  ));
  perform private.pos_tenant_patch('public.pos_cliente_codigo(uuid)',jsonb_build_array(
    jsonb_build_array($o$from public.pos_clientes where id = p_cliente_id;$o$,$n$from public.pos_clientes where id=p_cliente_id and sucursal_id=public.pos_sucursal_actual();$n$),
    jsonb_build_array($o$where id = p_cliente_id
         and codigo_recomendacion is null;$o$,$n$where id=p_cliente_id and sucursal_id=public.pos_sucursal_actual()
         and codigo_recomendacion is null;$n$)
  ));
  perform private.pos_tenant_patch('public.pos_cliente_productos(uuid,integer)',jsonb_build_array(jsonb_build_array($o$where v.cliente_id = p_cliente_id$o$,$n$where v.cliente_id = p_cliente_id and v.sucursal_id=public.pos_sucursal_actual()$n$)));
  perform private.pos_tenant_patch('public.pos_cliente_visitas_listar(uuid,integer)',jsonb_build_array(jsonb_build_array($o$where v.cliente_id = p_cliente_id$o$,$n$where v.cliente_id = p_cliente_id and v.sucursal_id=public.pos_sucursal_actual()$n$)));
  perform private.pos_tenant_patch('public.pos_clientes_stats()',jsonb_build_array(jsonb_build_array($o$from public.pos_clientes c;$o$,$n$from public.pos_clientes c where c.sucursal_id=public.pos_sucursal_actual();$n$)));

  -- Carta pública: permanece pública pero opera sólo con definición/registro de sucursal.
  perform private.pos_tenant_patch('public.pos_fidelidad_config()',jsonb_build_array(jsonb_build_array($o$where t.id = 1;$o$,$n$where t.sucursal_id=public.pos_sucursal_actual();$n$)));
  perform private.pos_tenant_patch('public.pos_premio_definicion(text)',jsonb_build_array(jsonb_build_array($o$where t.id = 1;$o$,$n$where t.sucursal_id=public.pos_sucursal_actual();$n$)));
  perform private.pos_tenant_patch('public.pos_cupon_emitir(text,text)',jsonb_build_array(
    jsonb_build_array($o$where t.id = 1;$o$,$n$where t.sucursal_id=public.pos_sucursal_actual();$n$),
    jsonb_build_array($o$and c.creado_en >= date_trunc('day', now())$o$,$n$and c.sucursal_id=public.pos_sucursal_actual() and c.creado_en >= date_trunc('day', now())$n$),
    jsonb_build_array($o$insert into public.pos_cupones (codigo, premio, descuento, mesa)
  values (v_codigo, coalesce(v_premio, ''), coalesce(v_desc, 0), v_mesa)$o$,$n$insert into public.pos_cupones (codigo, premio, descuento, mesa, sucursal_id)
  values (v_codigo, coalesce(v_premio, ''), coalesce(v_desc, 0), v_mesa, public.pos_sucursal_actual())$n$),
    jsonb_build_array($o$from public.pos_cupones c where c.codigo = v_codigo;$o$,$n$from public.pos_cupones c where c.codigo=v_codigo and c.sucursal_id=public.pos_sucursal_actual();$n$)
  ));
  perform private.pos_tenant_patch('public.pos_premio_solicitar(text,text,text,text,text)',jsonb_build_array(
    jsonb_build_array($o$and c.creado_en >= date_trunc('day', now())$o$,$n$and c.sucursal_id=public.pos_sucursal_actual() and c.creado_en >= date_trunc('day', now())$n$),
    jsonb_build_array($o$from public.carta_theme t where t.id = 1;$o$,$n$from public.carta_theme t where t.sucursal_id=public.pos_sucursal_actual();$n$),
    jsonb_build_array($o$insert into public.pos_cupones (codigo, premio, descuento, mesa, tipo, detalle, contacto, origen, creado_por)
  values (v_cod, v_prem, v_desc, v_mesa, v_tipo, v_det, v_con, 'carta', v_nom)$o$,$n$insert into public.pos_cupones (codigo, premio, descuento, mesa, tipo, detalle, contacto, origen, creado_por, sucursal_id)
  values (v_cod, v_prem, v_desc, v_mesa, v_tipo, v_det, v_con, 'carta', v_nom, public.pos_sucursal_actual())$n$)
  ));
  perform private.pos_tenant_patch('public.pos_premio_registrar(text,text,text,text,text,text)',jsonb_build_array(
    jsonb_build_array($o$from public.carta_theme t where t.id = 1;$o$,$n$from public.carta_theme t where t.sucursal_id=public.pos_sucursal_actual();$n$),
    jsonb_build_array($o$aprobado_en, aprobado_por
  ) values ($o$,$n$aprobado_en, aprobado_por, sucursal_id
  ) values ($n$),
    jsonb_build_array($o$case when v_auto then v_por else null end
  );$o$,$n$case when v_auto then v_por else null end,
    public.pos_sucursal_actual()
  );$n$)
  ));

  -- RPC de gestión de cupones: autorización central más filtros de sucursal.
  perform private.pos_tenant_patch('public.pos_cupon_aprobar(text,text)',jsonb_build_array(jsonb_build_array($o$and canjeado_en is null$o$,$n$and sucursal_id=public.pos_sucursal_actual() and canjeado_en is null$n$)));
  perform private.pos_tenant_patch('public.pos_cupon_aprobar(text,text,boolean)',jsonb_build_array(jsonb_build_array($o$and canjeado_en is null$o$,$n$and sucursal_id=public.pos_sucursal_actual() and canjeado_en is null$n$)));
  perform private.pos_tenant_patch('public.pos_cupon_buscar(text)',jsonb_build_array(jsonb_build_array($o$where c.codigo = upper(trim(p_codigo));$o$,$n$where c.codigo=upper(trim(p_codigo)) and c.sucursal_id=public.pos_sucursal_actual();$n$)));
  perform private.pos_tenant_patch('public.pos_cupon_canjear(text,text)',jsonb_build_array(
    jsonb_build_array($o$where codigo = upper(trim(p_codigo)) for update;$o$,$n$where codigo=upper(trim(p_codigo)) and sucursal_id=public.pos_sucursal_actual() for update;$n$),
    jsonb_build_array($o$where codigo = v_cupon.codigo
     and canjeado_en is null$o$,$n$where codigo=v_cupon.codigo and sucursal_id=public.pos_sucursal_actual()
     and canjeado_en is null$n$)
  ));
  perform private.pos_tenant_patch('public.pos_cupones_listar(boolean,integer,text)',jsonb_build_array(jsonb_build_array($o$where (v_tipo = '' or c.tipo = v_tipo)$o$,$n$where c.sucursal_id=public.pos_sucursal_actual() and (v_tipo = '' or c.tipo = v_tipo)$n$)));
  perform private.pos_tenant_patch('public.pos_cupones_stats()',jsonb_build_array(jsonb_build_array($o$from public.pos_cupones c;$o$,$n$from public.pos_cupones c where c.sucursal_id=public.pos_sucursal_actual();$n$)));
end;
$scope$;

drop function private.pos_tenant_patch(text,jsonb);

-- Resolver el conflicto PL/pgSQL entre el parámetro OUT premio y la columna.
do $premio$
declare v_sig text; v_def text; v_old text:='select activo, premio, descuento into v_on, v_prem, v_desc'||E'\n'||'    from public.pos_premio_definicion(v_tipo);';
v_new text:='select d.activo, d.premio, d.descuento into v_on, v_prem, v_desc'||E'\n'||'    from public.pos_premio_definicion(v_tipo) as d(activo, premio, descuento);';
begin
  foreach v_sig in array array['public.pos_premio_registrar(text,text,text,text,text,text)','public.pos_premio_solicitar(text,text,text,text,text)'] loop
    v_def:=pg_get_functiondef(to_regprocedure(v_sig));
    if position(v_old in v_def)=0 then raise exception 'No se encontró el fragmento esperado en %; se cancela la migración',v_sig; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end loop;
end;
$premio$;

commit;
