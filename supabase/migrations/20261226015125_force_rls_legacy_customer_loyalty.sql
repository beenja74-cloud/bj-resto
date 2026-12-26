-- Fuerza RLS también para propietarios no privilegiados en las tablas legacy de clientes.
-- Las funciones SECURITY DEFINER auditadas son propiedad de postgres, y postgres/service_role
-- conservan BYPASSRLS; las políticas y ACL existentes no se modifican.
alter table public.customer_identity force row level security;
alter table public.customer_business_membership force row level security;
alter table public.pos_cliente_beneficios force row level security;
alter table public.pos_cliente_beneficios_otorgados force row level security;
alter table public.pos_cliente_descuentos force row level security;
alter table public.pos_cliente_privacidad_solicitudes force row level security;
