-- Cierre de privilegios directos para tablas internas.
-- El acceso funcional ocurre exclusivamente por RPC SECURITY DEFINER
-- que valida sucursal, tenant, rol y/o token POS. Con RLS activo y
-- sin políticas, dejar SELECT/INSERT directo en anon o authenticated
-- crea una superficie innecesaria y dispara el Advisor Center.
revoke all on table public.pos_cliente_beneficios from anon, authenticated;
revoke all on table public.pos_cliente_beneficios_otorgados from anon, authenticated;
revoke all on table public.pos_cliente_descuentos from anon, authenticated;
revoke all on table public.saas_acceso_intentos from anon, authenticated;
