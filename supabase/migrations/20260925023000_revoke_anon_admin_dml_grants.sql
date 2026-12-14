-- Reduce la superficie de PostgREST para el rol anon.
-- Las lecturas públicas existentes de saas_estilo y saas_portada no se modifican.
-- Los permisos de authenticated se mantienen y siguen protegidos por RLS.
revoke insert, update, delete on table
  public.saas_admin_correos,
  public.saas_equipo_correos,
  public.saas_estilo,
  public.saas_portada,
  public.saas_restaurantes,
  public.saas_sucursales,
  public.tenant_repair_quarantine
from anon;
