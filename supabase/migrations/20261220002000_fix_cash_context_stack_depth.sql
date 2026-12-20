begin;

-- El contexto POS se usa desde las políticas RLS de cash_sessions, payments y
-- cash_movements. Si estas funciones vuelven a evaluar RLS al leer staff o la
-- sucursal, se forma el ciclo pos_actor_sucursal -> política -> pos_actor_sucursal
-- y PostgreSQL termina con "stack depth limit exceeded".
--
-- Son funciones SECURITY DEFINER y sólo devuelven el contexto ya autorizado;
-- desactivar row_security dentro de ellas evita la recursión sin abrir lecturas
-- directas desde el cliente.
alter function public.pos_actor_sucursal() set row_security = off;
alter function public.pos_local_de_trabajo() set row_security = off;
alter function public.pos_sucursal_actual() set row_security = off;
alter function public.pos_puede_editar_salon() set row_security = off;
alter function public.pos_pertenece_a_sucursal(uuid) set row_security = off;
alter function public.pos_session_can_view(text) set row_security = off;
alter function public.pos_session_can_view_any(text[]) set row_security = off;

commit;
