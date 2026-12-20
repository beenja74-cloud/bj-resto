begin;

create or replace function public.pos_enforce_kitchen_ticket_tenant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_sucursal uuid;
  v_order_tenant uuid;
  v_table_sucursal uuid;
  v_table_tenant uuid;
  v_table_code text;
begin
  if new.order_id is null then
    raise exception 'TENANT_MISMATCH: la comanda debe pertenecer a un pedido'
      using errcode = '42501';
  end if;

  select o.sucursal_id, o.tenant_id, t.sucursal_id, t.tenant_id, t.code
    into v_order_sucursal, v_order_tenant, v_table_sucursal, v_table_tenant, v_table_code
    from public.orders o
    join public.restaurant_tables t on t.id = o.table_id
   where o.id = new.order_id
   for key share of o, t;

  if not found then
    raise exception 'TENANT_MISMATCH: no se encontró el pedido y su mesa'
      using errcode = '42501';
  end if;

  if new.sucursal_id is distinct from v_order_sucursal
     or new.tenant_id is distinct from v_order_tenant
     or v_table_sucursal is distinct from v_order_sucursal
     or v_table_tenant is distinct from v_order_tenant then
    raise exception 'TENANT_MISMATCH: la comanda, el pedido y la mesa deben pertenecer al mismo local'
      using errcode = '42501';
  end if;

  if upper(trim(coalesce(new.table_code, ''))) <> upper(trim(coalesce(v_table_code, ''))) then
    raise exception 'TENANT_MISMATCH: el código de mesa no coincide con el pedido'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_pos_enforce_kitchen_ticket_tenant on public.kitchen_tickets;
create trigger trg_pos_enforce_kitchen_ticket_tenant
before insert or update of order_id, table_code, sucursal_id, tenant_id
on public.kitchen_tickets
for each row execute function public.pos_enforce_kitchen_ticket_tenant();

commit;
