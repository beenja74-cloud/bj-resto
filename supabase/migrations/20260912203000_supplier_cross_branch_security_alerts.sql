begin;

create or replace function public.inventory_assert_sucursal_access(p_sucursal uuid, p_operation text)
returns void language plpgsql security definer set search_path=public,extensions as $$
declare v_current uuid; v_id uuid;
begin
  v_current := public.pos_sucursal_actual();
  if p_sucursal is null or not public.pos_pertenece_a_sucursal(p_sucursal) then
    v_id := public.security_alert_emit(
      null, v_current, 'unauthorized_access', 'critical',
      'Intento de acceso entre sucursales',
      'Una operación de inventario intentó usar un contexto de sucursal no autorizado. No se almacenaron credenciales ni datos de negocio.',
      'cross-branch-inventory:' || coalesce(v_current::text,'unknown') || ':' || coalesce(p_sucursal::text,'unknown') || ':' || coalesce(p_operation,'unknown'),
      jsonb_build_object('operation', coalesce(p_operation,'unknown'), 'target_sucursal_present', p_sucursal is not null)
    );
    raise exception 'SUCURSAL_NO_AUTORIZADA' using errcode='42501';
  end if;
  if not public.pos_session_can_view('inventario') then raise exception 'Sin permiso de inventario'; end if;
end;
$$;
revoke all on function public.inventory_assert_sucursal_access(uuid,text) from public;
grant execute on function public.inventory_assert_sucursal_access(uuid,text) to anon,authenticated;

create or replace function public.inventory_suppliers_list(p_sucursal uuid default public.pos_sucursal_actual())
returns setof public.inventory_suppliers language plpgsql security definer set search_path=public as $$
begin
  perform public.inventory_assert_sucursal_access(p_sucursal,'supplier_list');
  return query select * from public.inventory_suppliers where sucursal_id=p_sucursal order by name limit 500;
end;
$$;
revoke all on function public.inventory_suppliers_list(uuid) from public;
grant execute on function public.inventory_suppliers_list(uuid) to anon,authenticated;

create or replace function public.inventory_purchases_list(p_sucursal uuid default public.pos_sucursal_actual())
returns table(id uuid,status text,invoice_number text,total numeric,ordered_at timestamptz,supplier_name text)
language plpgsql security definer set search_path=public as $$
begin
  perform public.inventory_assert_sucursal_access(p_sucursal,'purchase_list');
  return query select p.id,p.status,p.invoice_number,p.total,p.ordered_at,s.name from public.inventory_purchases p join public.inventory_suppliers s on s.id=p.supplier_id and s.sucursal_id=p.sucursal_id where p.sucursal_id=p_sucursal order by p.ordered_at desc limit 100;
end;
$$;
revoke all on function public.inventory_purchases_list(uuid) from public;
grant execute on function public.inventory_purchases_list(uuid) to anon,authenticated;

create or replace function public.inventory_supplier_save(p_id uuid default null,p_sucursal uuid default public.pos_sucursal_actual(),p_name text default '',p_tax_id text default null,p_contact_name text default null,p_phone text default null,p_email text default null,p_address text default null,p_payment_terms text default null,p_notes text default null,p_active boolean default true) returns public.inventory_suppliers language plpgsql security definer set search_path=public as $$ declare v public.inventory_suppliers; begin perform public.inventory_assert_sucursal_access(p_sucursal,case when p_id is null then 'supplier_create' else 'supplier_update' end); if p_id is null then insert into public.inventory_suppliers(sucursal_id,name,tax_id,contact_name,phone,email,address,payment_terms,notes,active) values(p_sucursal,trim(p_name),nullif(trim(p_tax_id),''),nullif(trim(p_contact_name),''),nullif(trim(p_phone),''),nullif(trim(p_email),''),nullif(trim(p_address),''),nullif(trim(p_payment_terms),''),nullif(trim(p_notes),''),p_active) returning * into v; else update public.inventory_suppliers set name=trim(p_name),tax_id=nullif(trim(p_tax_id),''),contact_name=nullif(trim(p_contact_name),''),phone=nullif(trim(p_phone),''),email=nullif(trim(p_email),''),address=nullif(trim(p_address),''),payment_terms=nullif(trim(p_payment_terms),''),notes=nullif(trim(p_notes),''),active=p_active where id=p_id and sucursal_id=p_sucursal returning * into v; if not found then raise exception 'Proveedor no pertenece a esta sucursal' using errcode='42501'; end if; end if; return v; end; $$;
revoke all on function public.inventory_supplier_save(uuid,uuid,text,text,text,text,text,text,text,text,boolean) from public;
grant execute on function public.inventory_supplier_save(uuid,uuid,text,text,text,text,text,text,text,text,boolean) to anon,authenticated;

create or replace function public.inventory_supplier_delete(p_id uuid,p_sucursal uuid default public.pos_sucursal_actual()) returns boolean language plpgsql security definer set search_path=public as $$ begin perform public.inventory_assert_sucursal_access(p_sucursal,'supplier_delete'); if exists(select 1 from public.inventory_purchases where supplier_id=p_id and sucursal_id=p_sucursal) then raise exception 'No se puede borrar: tiene compras registradas'; end if; delete from public.inventory_suppliers where id=p_id and sucursal_id=p_sucursal; if not found then raise exception 'Proveedor no pertenece a esta sucursal' using errcode='42501'; end if; return true; end; $$;
revoke all on function public.inventory_supplier_delete(uuid,uuid) from public;
grant execute on function public.inventory_supplier_delete(uuid,uuid) to anon,authenticated;

commit;
