-- Proveedores, compras y entregas aislados por tenant y sucursal.
-- El mismo proveedor comercial puede registrarse de forma independiente en varios locales.
create table if not exists public.inventory_suppliers (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null,
  sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 160), tax_id text,
  contact_name text, phone text, email text, address text, payment_terms text, notes text,
  active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists inventory_suppliers_branch_identity_idx on public.inventory_suppliers(sucursal_id, lower(trim(name)), coalesce(lower(trim(tax_id)),''));
create index if not exists inventory_suppliers_branch_idx on public.inventory_suppliers(sucursal_id, active, lower(name));
create table if not exists public.inventory_purchases (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null,
  sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade,
  supplier_id uuid not null references public.inventory_suppliers(id) on delete restrict,
  status text not null default 'solicitada' check(status in ('borrador','solicitada','parcial','recibida','anulada')),
  invoice_number text, ordered_at timestamptz not null default now(), expected_at timestamptz,
  subtotal numeric not null default 0 check(subtotal >= 0), tax numeric not null default 0 check(tax >= 0), total numeric not null default 0 check(total = subtotal + tax),
  notes text, created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists inventory_purchases_invoice_idx on public.inventory_purchases(sucursal_id, invoice_number) where invoice_number is not null and length(trim(invoice_number)) > 0;
create index if not exists inventory_purchases_branch_date_idx on public.inventory_purchases(sucursal_id, ordered_at desc);
create table if not exists public.inventory_purchase_lines (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null,
  sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade,
  purchase_id uuid not null references public.inventory_purchases(id) on delete cascade,
  inventory_item_id uuid references public.inventory_items(id) on delete restrict,
  description text not null, ordered_qty numeric not null check(ordered_qty > 0), received_qty numeric not null default 0 check(received_qty >= 0 and received_qty <= ordered_qty), unit_cost numeric not null default 0 check(unit_cost >= 0), created_at timestamptz not null default now()
);
create index if not exists inventory_purchase_lines_purchase_idx on public.inventory_purchase_lines(purchase_id, sucursal_id);
create table if not exists public.inventory_deliveries (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null,
  sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade,
  supplier_id uuid not null references public.inventory_suppliers(id) on delete restrict,
  purchase_id uuid references public.inventory_purchases(id) on delete set null,
  delivery_number text, delivered_at timestamptz not null default now(), received_by text, notes text, created_at timestamptz not null default now()
);
create index if not exists inventory_deliveries_branch_date_idx on public.inventory_deliveries(sucursal_id, delivered_at desc);
create table if not exists public.inventory_delivery_lines (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null,
  sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade,
  delivery_id uuid not null references public.inventory_deliveries(id) on delete cascade,
  inventory_item_id uuid references public.inventory_items(id) on delete restrict,
  description text not null, received_qty numeric not null check(received_qty > 0), unit_cost numeric not null default 0 check(unit_cost >= 0), created_at timestamptz not null default now()
);
create index if not exists inventory_delivery_lines_delivery_idx on public.inventory_delivery_lines(delivery_id, sucursal_id);

create or replace function public.inventory_set_tenant_from_branch() returns trigger language plpgsql security definer set search_path=public as $$
begin select s.restaurante_id into new.tenant_id from public.saas_sucursales s where s.id=new.sucursal_id; if new.tenant_id is null then raise exception 'Sucursal sin tenant válido'; end if; if tg_table_name in ('inventory_suppliers','inventory_purchases') then new.updated_at=now(); end if; return new; end; $$;

drop trigger if exists inventory_suppliers_tenant on public.inventory_suppliers; create trigger inventory_suppliers_tenant before insert or update on public.inventory_suppliers for each row execute function public.inventory_set_tenant_from_branch();
drop trigger if exists inventory_purchases_tenant on public.inventory_purchases; create trigger inventory_purchases_tenant before insert or update on public.inventory_purchases for each row execute function public.inventory_set_tenant_from_branch();
drop trigger if exists inventory_purchase_lines_tenant on public.inventory_purchase_lines; create trigger inventory_purchase_lines_tenant before insert or update on public.inventory_purchase_lines for each row execute function public.inventory_set_tenant_from_branch();
drop trigger if exists inventory_deliveries_tenant on public.inventory_deliveries; create trigger inventory_deliveries_tenant before insert or update on public.inventory_deliveries for each row execute function public.inventory_set_tenant_from_branch();
drop trigger if exists inventory_delivery_lines_tenant on public.inventory_delivery_lines; create trigger inventory_delivery_lines_tenant before insert or update on public.inventory_delivery_lines for each row execute function public.inventory_set_tenant_from_branch();

revoke all on table public.inventory_suppliers,public.inventory_purchases,public.inventory_purchase_lines,public.inventory_deliveries,public.inventory_delivery_lines from anon;
grant select,insert,update,delete on table public.inventory_suppliers,public.inventory_purchases,public.inventory_purchase_lines,public.inventory_deliveries,public.inventory_delivery_lines to authenticated;
grant all on table public.inventory_suppliers,public.inventory_purchases,public.inventory_purchase_lines,public.inventory_deliveries,public.inventory_delivery_lines to service_role;

do $$ declare t text; begin foreach t in array array['inventory_suppliers','inventory_purchases','inventory_purchase_lines','inventory_deliveries','inventory_delivery_lines'] loop execute format('alter table public.%I enable row level security',t); execute format('drop policy if exists "inventory branch isolation" on public.%I',t); execute format('create policy "inventory branch isolation" on public.%I for all to authenticated using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_session_can_view(''inventario'')) with check (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_session_can_view(''inventario''))',t); end loop; end $$;

create or replace function public.inventory_supplier_save(p_id uuid default null,p_sucursal uuid default public.pos_sucursal_actual(),p_name text default '',p_tax_id text default null,p_contact_name text default null,p_phone text default null,p_email text default null,p_address text default null,p_payment_terms text default null,p_notes text default null,p_active boolean default true) returns public.inventory_suppliers language plpgsql security definer set search_path=public as $$ declare v public.inventory_suppliers; begin if not public.pos_pertenece_a_sucursal(p_sucursal) or not public.pos_session_can_view('inventario') then raise exception 'Sin permiso de inventario'; end if; if p_id is null then insert into public.inventory_suppliers(sucursal_id,name,tax_id,contact_name,phone,email,address,payment_terms,notes,active) values(p_sucursal,trim(p_name),nullif(trim(p_tax_id),''),nullif(trim(p_contact_name),''),nullif(trim(p_phone),''),nullif(trim(p_email),''),nullif(trim(p_address),''),nullif(trim(p_payment_terms),''),nullif(trim(p_notes),''),p_active) returning * into v; else update public.inventory_suppliers set name=trim(p_name),tax_id=nullif(trim(p_tax_id),''),contact_name=nullif(trim(p_contact_name),''),phone=nullif(trim(p_phone),''),email=nullif(trim(p_email),''),address=nullif(trim(p_address),''),payment_terms=nullif(trim(p_payment_terms),''),notes=nullif(trim(p_notes),''),active=p_active where id=p_id and sucursal_id=p_sucursal returning * into v; if not found then raise exception 'Proveedor no pertenece a esta sucursal'; end if; end if; return v; end; $$;
revoke all on function public.inventory_supplier_save(uuid,uuid,text,text,text,text,text,text,text,text,boolean) from public; grant execute on function public.inventory_supplier_save(uuid,uuid,text,text,text,text,text,text,text,text,boolean) to authenticated;
create or replace function public.inventory_supplier_delete(p_id uuid,p_sucursal uuid default public.pos_sucursal_actual()) returns boolean language plpgsql security definer set search_path=public as $$ begin if not public.pos_pertenece_a_sucursal(p_sucursal) or not public.pos_session_can_view('inventario') then raise exception 'Sin permiso de inventario'; end if; if exists(select 1 from public.inventory_purchases where supplier_id=p_id and sucursal_id=p_sucursal) then raise exception 'No se puede borrar: tiene compras registradas'; end if; delete from public.inventory_suppliers where id=p_id and sucursal_id=p_sucursal; return found; end; $$;
revoke all on function public.inventory_supplier_delete(uuid,uuid) from public; grant execute on function public.inventory_supplier_delete(uuid,uuid) to authenticated;

create or replace function public.inventory_purchase_create(p_sucursal uuid,p_supplier uuid,p_lines jsonb,p_invoice text default null,p_notes text default null,p_created_by text default null) returns uuid language plpgsql security definer set search_path=public as $$ declare v_id uuid; v jsonb; v_item public.inventory_items; v_sub numeric=0; begin if not public.pos_pertenece_a_sucursal(p_sucursal) or not public.pos_session_can_view('inventario') then raise exception 'Sin permiso de inventario'; end if; if not exists(select 1 from public.inventory_suppliers where id=p_supplier and sucursal_id=p_sucursal and active) then raise exception 'Proveedor inválido para esta sucursal'; end if; if jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)=0 then raise exception 'La compra debe tener líneas'; end if; insert into public.inventory_purchases(sucursal_id,supplier_id,status,invoice_number,notes,created_by) values(p_sucursal,p_supplier,'solicitada',nullif(trim(p_invoice),''),p_notes,p_created_by) returning id into v_id; for v in select * from jsonb_array_elements(p_lines) loop select * into v_item from public.inventory_items where id=(v->>'inventory_item_id')::uuid and sucursal_id=p_sucursal; if not found then raise exception 'Insumo no pertenece a esta sucursal'; end if; insert into public.inventory_purchase_lines(sucursal_id,purchase_id,inventory_item_id,description,ordered_qty,unit_cost) values(p_sucursal,v_id,v_item.id,coalesce(nullif(trim(v->>'description'),''),v_item.name),(v->>'qty')::numeric,coalesce((v->>'unit_cost')::numeric,0)); v_sub:=v_sub+((v->>'qty')::numeric*coalesce((v->>'unit_cost')::numeric,0)); end loop; update public.inventory_purchases set subtotal=v_sub,total=v_sub where id=v_id; return v_id; end; $$;
revoke all on function public.inventory_purchase_create(uuid,uuid,jsonb,text,text,text) from public; grant execute on function public.inventory_purchase_create(uuid,uuid,jsonb,text,text,text) to authenticated;

create or replace function public.inventory_purchase_receive(p_purchase uuid,p_sucursal uuid default public.pos_sucursal_actual(),p_delivery_number text default null,p_received_by text default null,p_notes text default null) returns uuid language plpgsql security definer set search_path=public as $$ declare p record; l record; d uuid; q numeric; begin if not public.pos_pertenece_a_sucursal(p_sucursal) or not public.pos_session_can_view('inventario') then raise exception 'Sin permiso de inventario'; end if; select * into p from public.inventory_purchases where id=p_purchase and sucursal_id=p_sucursal for update; if not found then raise exception 'Compra no pertenece a esta sucursal'; end if; if p.status in ('recibida','anulada') then raise exception 'Compra no se puede recibir en este estado'; end if; insert into public.inventory_deliveries(sucursal_id,supplier_id,purchase_id,delivery_number,received_by,notes) values(p_sucursal,p.supplier_id,p.id,nullif(trim(p_delivery_number),''),p_received_by,p_notes) returning id into d; for l in select * from public.inventory_purchase_lines where purchase_id=p.id and sucursal_id=p_sucursal for update loop q:=l.ordered_qty-l.received_qty; if q>0 then insert into public.inventory_delivery_lines(sucursal_id,delivery_id,inventory_item_id,description,received_qty,unit_cost) values(p_sucursal,d,l.inventory_item_id,l.description,q,l.unit_cost); update public.inventory_items set stock=stock+q where id=l.inventory_item_id and sucursal_id=p_sucursal; update public.inventory_purchase_lines set received_qty=ordered_qty where id=l.id; insert into public.inventory_movements(sucursal_id,inventory_item_id,delta,stock_after,reason,detail,actor_name) select p_sucursal,l.inventory_item_id,q,i.stock,'compra','Compra '||p.id::text,p_received_by from public.inventory_items i where i.id=l.inventory_item_id; end if; end loop; update public.inventory_purchases set status='recibida' where id=p.id; return d; end; $$;
revoke all on function public.inventory_purchase_receive(uuid,uuid,text,text,text) from public; grant execute on function public.inventory_purchase_receive(uuid,uuid,text,text,text) to authenticated;
