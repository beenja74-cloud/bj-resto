begin;

-- pos_local_trabajo() no existe en RESTO-SAAS. El contexto vigente de la
-- sucursal seleccionada y autorizada es pos_sucursal_actual().
create or replace function public.pos_puede_editar_salon()
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
set row_security = off
as $function$
declare
  v_local uuid := public.pos_sucursal_actual();
  v_staff record;
begin
  if v_local is null then return false; end if;
  if public.saas_es_superadmin() then return true; end if;

  select * into v_staff from public.pos_try_session(public.pos_request_token());
  if found and v_staff.role = 'admin' and public.pos_actor_sucursal() = v_local then
    return true;
  end if;

  if auth.uid() is null then return false; end if;
  if public.saas_puede_administrar_sucursal(v_local, auth.uid()) then return true; end if;

  return exists (
    select 1
      from public.saas_usuario_sucursal us
     where us.user_id = auth.uid()
       and us.sucursal_id = v_local
  );
end;
$function$;

commit;
