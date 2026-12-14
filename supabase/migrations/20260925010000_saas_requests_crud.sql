-- 2026-09-25 · Solicitudes demo: rechazo con motivo y eliminación lógica
-- Conserva el historial: eliminar cambia el estado a `eliminada`, no borra filas.

alter table public.saas_demo_solicitudes
  drop constraint if exists saas_demo_solicitudes_estado_check;

alter table public.saas_demo_solicitudes
  add constraint saas_demo_solicitudes_estado_check
  check (estado in (
    'pendiente', 'en_preparacion', 'confirmado', 'contactado', 'convertido',
    'descartado', 'eliminada', 'vencida'
  ));

alter table public.saas_demo_solicitudes
  add column if not exists motivo text;

-- El equipo puede ocultar una solicitud no provisionada sin destruir trazabilidad.
drop function if exists public.saas_demo_eliminar(uuid, text);
create function public.saas_demo_eliminar(
  p_id uuid,
  p_motivo text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_estado text;
begin
  if not public.saas_es_admin() then
    raise exception 'PERMISO_DENEGADO: sólo el equipo del servicio puede eliminar solicitudes'
      using errcode = '42501';
  end if;

  select d.estado into v_estado
    from public.saas_demo_solicitudes d
   where d.id = p_id
   for update;

  if v_estado is null then
    raise exception 'SOLICITUD_NO_ENCONTRADA: esta solicitud no existe'
      using errcode = '22023';
  end if;

  if v_estado = 'confirmado' then
    raise exception 'SOLICITUD_PROVISIONADA: una demo confirmada no se puede eliminar; archiva el restaurante'
      using errcode = '22023';
  end if;

  update public.saas_demo_solicitudes d
     set estado = 'eliminada',
         motivo = coalesce(nullif(btrim(p_motivo), ''), d.motivo, 'Eliminada manualmente por el equipo'),
         actualizado = now()
   where d.id = p_id;
end;
$$;

revoke all on function public.saas_demo_eliminar(uuid, text) from public, anon;
grant execute on function public.saas_demo_eliminar(uuid, text) to authenticated;

-- Reemplazamos el listado para incluir el motivo sin exponer credenciales.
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
  motivo            text,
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
           d.ciudad, d.tipo_negocio, d.mensaje, d.motivo,
           d.restaurante_id, d.sucursal_id, d.slug, d.demo_desde, d.demo_hasta,
           d.estado,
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
       when 'descartado' then 5
       when 'vencida' then 6
       else 7
     end, d.creado desc;
end;
$$;

revoke all on function public.saas_demo_listar() from public, anon;
grant execute on function public.saas_demo_listar() to authenticated;

-- El rechazo existente queda documentado y exige motivo desde la interfaz.
comment on function public.saas_demo_rechazar(uuid, text)
is 'Marca una solicitud como descartada y guarda el motivo operativo; no elimina historial';
