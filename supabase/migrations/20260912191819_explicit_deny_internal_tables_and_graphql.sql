-- Deny-by-default explícito para tablas internas sin API directa.
-- Las funciones SECURITY DEFINER del servicio y service_role no dependen
-- de privilegios DML directos de anon/authenticated.

do $$
declare
  t text;
begin
  foreach t in array array[
    'pos_cliente_beneficios',
    'pos_cliente_beneficios_otorgados',
    'pos_cliente_descuentos',
    'saas_acceso_intentos',
    'saas_auditorias_web',
    'saas_avisos_cobro',
    'saas_clientes_privados',
    'saas_cobros',
    'saas_colaboraciones',
    'saas_demo_rate_limits',
    'saas_usuarios_privados',
    'staff_login_attempts'
  ] loop
    execute format('drop policy if exists %I on public.%I', 'deny direct public access', t);
    execute format('create policy %I on public.%I for all to anon, authenticated using (false) with check (false)', 'deny direct public access', t);
  end loop;
end $$;

-- Objetos internos sin consumidores directos en frontend/scripts.
-- La aplicación los consulta a través de RPC protegidas, no mediante PostgREST.
revoke select on table
  public.autoservicio_cobros,
  public.autoservicio_decisiones,
  public.menu_item_ingredients,
  public.order_line_removals,
  public.pos_branch_job_locks,
  public.pos_command_outbox,
  public.saas_admin_correos,
  public.saas_alertas,
  public.saas_config,
  public.saas_dias,
  public.saas_equipo_correos,
  public.saas_equipo_sucursales,
  public.saas_usuario_sucursal,
  public.tenant_repair_quarantine
from anon, authenticated;
