create or replace function public.inventory_set_tenant_from_branch() returns trigger language plpgsql security definer set search_path=public as $$
begin
  select s.restaurante_id into new.tenant_id from public.saas_sucursales s where s.id=new.sucursal_id;
  if new.tenant_id is null then raise exception 'Sucursal sin tenant válido'; end if;
  if tg_table_name in ('inventory_suppliers','inventory_purchases') then new.updated_at=now(); end if;
  return new;
end;
$$;
