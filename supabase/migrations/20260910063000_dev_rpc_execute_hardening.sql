-- 118 · Endurecimiento de RPCs del panel de desarrolladores
--
-- Las funciones de operación SaaS ya validan permisos internamente, pero no
-- deben exponerse al rol anon. Reducimos la superficie de ataque y hacemos
-- explícito que sólo una cuenta autenticada del panel puede leer/marcar alertas.

begin;

-- Funciones públicas que permanecen accesibles sin sesión.
-- saas_demo_solicitar_revision, saas_demo_disponible, saas_estado,
-- saas_sucursales_publicas, saas_estilo_marca y saas_portada_marca no se tocan.

revoke execute on function public.saas_acceso_canjear(text) from anon;
revoke execute on function public.saas_alertas_pendientes(uuid) from anon;
revoke execute on function public.saas_alerta_vista(uuid) from anon;
revoke execute on function public.saas_autoregistro() from anon;
revoke execute on function public.saas_clave_nueva() from anon;
revoke execute on function public.saas_alcance_total(uuid) from anon;
revoke execute on function public.saas_es_admin(uuid) from anon;
revoke execute on function public.saas_es_desarrollador(uuid) from anon;
revoke execute on function public.saas_es_dueno(uuid) from anon;
revoke execute on function public.saas_es_super(uuid) from anon;
revoke execute on function public.saas_mi_rol(uuid) from anon;
revoke execute on function public.saas_mis_sucursales() from anon;
revoke execute on function public.saas_soy_admin() from anon;
revoke execute on function public.saas_ve_sucursal(uuid) from anon;
revoke execute on function public.saas_vistas_plan(uuid) from anon;
revoke execute on function public.saas_exige_dueno() from anon;
revoke execute on function public.saas_exige_sucursal(uuid) from anon;
revoke execute on function public.saas_trg_proteger_desarrolladores() from anon;
revoke execute on function public.saas_trg_sincronizar_desarrollador() from anon;

-- Esta RPC sólo se usa desde el panel autenticado y su tabla contiene
-- mensajes internos por sucursal.
create or replace function public.saas_alerta_vista(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.saas_es_admin() then
    raise exception 'PERMISO_DENEGADO: sólo el equipo del servicio puede marcar alertas'
      using errcode = '42501';
  end if;

  update public.saas_alertas
     set vista = true
   where id = p_id;
end;
$$;

revoke execute on function public.saas_alerta_vista(uuid) from public;
grant execute on function public.saas_alerta_vista(uuid) to authenticated;

commit;
