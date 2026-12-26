-- Consulta mínima para reconocimiento QR en pedido.
-- No amplía pos_clientes_listar: un garzón sólo recibe el cliente
-- identificado en su sucursal operativa, nunca el listado completo.
create or replace function public.pos_cliente_qr_buscar(p_q text default '')
returns setof public.pos_clientes
language plpgsql
stable
security definer
set search_path to 'public', 'extensions', 'pg_temp'
set row_security to off
as $$
declare
  v_q text := lower(trim(coalesce(p_q, '')));
  v_telefono text := regexp_replace(v_q, '[^0-9]', '', 'g');
  v_sucursal uuid := public.pos_sucursal_actual();
begin
  if not public.pos_session_can_view_any(array['caja', 'caja_propia', 'admin']) then
    raise exception 'Sin permiso para reconocer clientes';
  end if;
  if v_sucursal is null or v_q = '' then
    return;
  end if;
  return query
    select c.*
      from public.pos_clientes c
     where c.sucursal_id = v_sucursal
       and (c.telefono = v_telefono or lower(c.email) = v_q)
     order by c.ultima_visita desc nulls last, c.creado_en desc
     limit 1;
end;
$$;

revoke all on function public.pos_cliente_qr_buscar(text) from public;
revoke execute on function public.pos_cliente_qr_buscar(text) from anon;
grant execute on function public.pos_cliente_qr_buscar(text) to authenticated, service_role;
