-- Frontera explícita de tenant para POS, cocina, impresión y turnos.
-- sucursal_id sigue siendo el alcance operativo; tenant_id fija el dueño
-- empresarial de esa sucursal y evita relaciones cross-tenant futuras.
begin;

alter table public.print_jobs add column if not exists tenant_id uuid;
alter table public.printer_profiles add column if not exists tenant_id uuid;
alter table public.order_lines add column if not exists tenant_id uuid;
alter table public.orders add column if not exists tenant_id uuid;
alter table public.menu_items add column if not exists tenant_id uuid;
alter table public.menu_categories add column if not exists tenant_id uuid;
alter table public.kitchen_tickets add column if not exists tenant_id uuid;
alter table public.shift_handovers add column if not exists tenant_id uuid;
alter table public.cash_sessions add column if not exists tenant_id uuid;
alter table public.restaurant_tables add column if not exists tenant_id uuid;
alter table public.sections add column if not exists tenant_id uuid;
alter table public.payments add column if not exists tenant_id uuid;
alter table public.staff add column if not exists tenant_id uuid;
alter table public.staff_sessions add column if not exists sucursal_id uuid;
alter table public.staff_sessions add column if not exists tenant_id uuid;
alter table public.inventory_items add column if not exists tenant_id uuid;
alter table public.inventory_movements add column if not exists tenant_id uuid;
alter table public.menu_item_recipes add column if not exists tenant_id uuid;
alter table public.cash_movements add column if not exists tenant_id uuid;

-- El backfill sólo completa metadatos de pertenencia; algunos triggers de
-- negocio rechazan cualquier UPDATE sobre pedidos ya pagados. Se desactivan
-- temporalmente los triggers de usuario y se reactivan antes de constraints.
alter table public.print_jobs disable trigger user;
alter table public.printer_profiles disable trigger user;
alter table public.order_lines disable trigger user;
alter table public.orders disable trigger user;
alter table public.menu_items disable trigger user;
alter table public.menu_categories disable trigger user;
alter table public.kitchen_tickets disable trigger user;
alter table public.shift_handovers disable trigger user;
alter table public.cash_sessions disable trigger user;
alter table public.restaurant_tables disable trigger user;
alter table public.sections disable trigger user;
alter table public.payments disable trigger user;
alter table public.staff disable trigger user;
alter table public.staff_sessions disable trigger user;
alter table public.inventory_items disable trigger user;
alter table public.inventory_movements disable trigger user;
alter table public.menu_item_recipes disable trigger user;
alter table public.cash_movements disable trigger user;

-- Backfill desde la sucursal canónica.
update public.print_jobs x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.printer_profiles x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.order_lines x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.orders x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.menu_items x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.menu_categories x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.kitchen_tickets x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.shift_handovers x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.cash_sessions x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.restaurant_tables x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.sections x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.payments x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.staff x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.staff_sessions ss set sucursal_id=st.sucursal_id, tenant_id=st.tenant_id from public.staff st where ss.staff_id=st.id and (ss.sucursal_id is null or ss.tenant_id is null);
update public.inventory_items x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.inventory_movements x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.menu_item_recipes x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;
update public.cash_movements x set tenant_id=s.restaurante_id from public.saas_sucursales s where x.tenant_id is null and x.sucursal_id=s.id;

-- No inferir ni reasignar sucursal: abortar si queda lineage faltante o ambiguo.
do $$
begin
  if exists (select 1 from public.inventory_items x left join public.saas_sucursales s on s.id=x.sucursal_id where x.sucursal_id is null or x.tenant_id is null or s.id is null or x.tenant_id is distinct from s.restaurante_id) then raise exception 'inventory_items: sucursal/tenant ausente o inconsistente'; end if;
  if exists (select 1 from public.inventory_movements x left join public.saas_sucursales s on s.id=x.sucursal_id where x.sucursal_id is null or x.tenant_id is null or s.id is null or x.tenant_id is distinct from s.restaurante_id) then raise exception 'inventory_movements: sucursal/tenant ausente o inconsistente'; end if;
  if exists (select 1 from public.menu_item_recipes x left join public.saas_sucursales s on s.id=x.sucursal_id where x.sucursal_id is null or x.tenant_id is null or s.id is null or x.tenant_id is distinct from s.restaurante_id) then raise exception 'menu_item_recipes: sucursal/tenant ausente o inconsistente'; end if;
  if exists (select 1 from public.cash_movements x left join public.saas_sucursales s on s.id=x.sucursal_id where x.sucursal_id is null or x.tenant_id is null or s.id is null or x.tenant_id is distinct from s.restaurante_id) then raise exception 'cash_movements: sucursal/tenant ausente o inconsistente'; end if;
end;
$$;

alter table public.print_jobs enable trigger user;
alter table public.printer_profiles enable trigger user;
alter table public.order_lines enable trigger user;
alter table public.orders enable trigger user;
alter table public.menu_items enable trigger user;
alter table public.menu_categories enable trigger user;
alter table public.kitchen_tickets enable trigger user;
alter table public.shift_handovers enable trigger user;
alter table public.cash_sessions enable trigger user;
alter table public.restaurant_tables enable trigger user;
alter table public.sections enable trigger user;
alter table public.payments enable trigger user;
alter table public.staff enable trigger user;
alter table public.staff_sessions enable trigger user;
alter table public.inventory_items enable trigger user;
alter table public.inventory_movements enable trigger user;
alter table public.menu_item_recipes enable trigger user;
alter table public.cash_movements enable trigger user;

create or replace function public.set_operational_tenant()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_tenant uuid; v_staff_sucursal uuid;
begin
  if tg_table_name = 'staff_sessions' then
    select st.sucursal_id, st.tenant_id into v_staff_sucursal, v_tenant from public.staff st where st.id=new.staff_id;
    if new.sucursal_id is null then new.sucursal_id:=v_staff_sucursal; end if;
  else
    select s.restaurante_id into v_tenant from public.saas_sucursales s where s.id=new.sucursal_id;
  end if;
  if new.sucursal_id is null or v_tenant is null then raise exception 'Registro operativo sin sucursal/tenant válido'; end if;
  if new.tenant_id is not null and new.tenant_id is distinct from v_tenant then raise exception 'La sucursal no pertenece al tenant informado'; end if;
  new.tenant_id:=v_tenant;
  return new;
end; $$;

-- Toda escritura existente que sólo envía sucursal_id queda normalizada.
drop trigger if exists trg_operational_tenant on public.print_jobs;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.print_jobs for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.printer_profiles;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.printer_profiles for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.order_lines;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.order_lines for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.orders;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.orders for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.menu_items;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.menu_items for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.menu_categories;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.menu_categories for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.kitchen_tickets;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.kitchen_tickets for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.shift_handovers;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.shift_handovers for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.cash_sessions;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.cash_sessions for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.restaurant_tables;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.restaurant_tables for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.sections;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.sections for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.payments;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.payments for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.staff;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.staff for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.staff_sessions;
create trigger trg_operational_tenant before insert or update of staff_id,sucursal_id,tenant_id on public.staff_sessions for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.inventory_items;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.inventory_items for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.inventory_movements;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.inventory_movements for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.menu_item_recipes;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.menu_item_recipes for each row execute function public.set_operational_tenant();
drop trigger if exists trg_operational_tenant on public.cash_movements;
create trigger trg_operational_tenant before insert or update of sucursal_id,tenant_id on public.cash_movements for each row execute function public.set_operational_tenant();

-- Contención RESTRICTIVE: ninguna política permisiva anterior puede abrir el
-- acceso a otra sucursal; tenant_rls_can_access se endurece al final del chain.
alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.menu_item_recipes enable row level security;
alter table public.cash_movements enable row level security;
drop policy if exists tenant_cascade_boundary on public.inventory_items;
create policy tenant_cascade_boundary on public.inventory_items as restrictive for all to anon,authenticated using (public.tenant_rls_can_access(sucursal_id)) with check (public.tenant_rls_can_access(sucursal_id));
drop policy if exists tenant_cascade_boundary on public.inventory_movements;
create policy tenant_cascade_boundary on public.inventory_movements as restrictive for all to anon,authenticated using (public.tenant_rls_can_access(sucursal_id)) with check (public.tenant_rls_can_access(sucursal_id));
drop policy if exists tenant_cascade_boundary on public.menu_item_recipes;
create policy tenant_cascade_boundary on public.menu_item_recipes as restrictive for all to anon,authenticated using (public.tenant_rls_can_access(sucursal_id)) with check (public.tenant_rls_can_access(sucursal_id));
drop policy if exists tenant_cascade_boundary on public.cash_movements;
create policy tenant_cascade_boundary on public.cash_movements as restrictive for all to anon,authenticated using (public.tenant_rls_can_access(sucursal_id)) with check (public.tenant_rls_can_access(sucursal_id));

-- staff_sessions queda protegido por la misma frontera.
alter table public.staff_sessions enable row level security;
alter table public.staff_sessions force row level security;
drop policy if exists tenant_cascade_boundary on public.staff_sessions;
create policy tenant_cascade_boundary on public.staff_sessions for all to anon,authenticated using (public.tenant_rls_can_access(sucursal_id)) with check (public.tenant_rls_can_access(sucursal_id));

-- Constraints de pertenencia empresarial y relaciones operativas.
alter table public.saas_sucursales drop constraint if exists saas_sucursales_id_restaurante_key;
alter table public.saas_sucursales add constraint saas_sucursales_id_restaurante_key unique (id,restaurante_id);

alter table public.print_jobs alter column tenant_id set not null;
alter table public.printer_profiles alter column tenant_id set not null;
alter table public.order_lines alter column tenant_id set not null;
alter table public.orders alter column tenant_id set not null;
alter table public.menu_items alter column tenant_id set not null;
alter table public.menu_categories alter column tenant_id set not null;
alter table public.kitchen_tickets alter column tenant_id set not null;
alter table public.shift_handovers alter column tenant_id set not null;
alter table public.cash_sessions alter column tenant_id set not null;
alter table public.restaurant_tables alter column tenant_id set not null;
alter table public.sections alter column tenant_id set not null;
alter table public.payments alter column tenant_id set not null;
alter table public.staff alter column tenant_id set not null;
alter table public.staff_sessions alter column sucursal_id set not null;
alter table public.staff_sessions alter column tenant_id set not null;
alter table public.inventory_items alter column sucursal_id set not null;
alter table public.inventory_items alter column tenant_id set not null;
alter table public.inventory_movements alter column sucursal_id set not null;
alter table public.inventory_movements alter column tenant_id set not null;
alter table public.menu_item_recipes alter column sucursal_id set not null;
alter table public.menu_item_recipes alter column tenant_id set not null;
alter table public.cash_movements alter column sucursal_id set not null;
alter table public.cash_movements alter column tenant_id set not null;

-- FKs empresariales principales: impiden que un registro apunte a una sucursal de otro tenant.
alter table public.print_jobs add constraint print_jobs_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.printer_profiles add constraint printer_profiles_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.order_lines add constraint order_lines_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.orders add constraint orders_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.menu_items add constraint menu_items_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.menu_categories add constraint menu_categories_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.kitchen_tickets add constraint kitchen_tickets_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.shift_handovers add constraint shift_handovers_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.cash_sessions add constraint cash_sessions_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.restaurant_tables add constraint restaurant_tables_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.sections add constraint sections_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.payments add constraint payments_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.staff add constraint staff_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
alter table public.staff_sessions add constraint staff_sessions_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id);
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.inventory_items'::regclass and conname='inventory_items_sucursal_tenant_fk') then alter table public.inventory_items add constraint inventory_items_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id); end if;
  if not exists (select 1 from pg_constraint where conrelid='public.inventory_movements'::regclass and conname='inventory_movements_sucursal_tenant_fk') then alter table public.inventory_movements add constraint inventory_movements_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id); end if;
  if not exists (select 1 from pg_constraint where conrelid='public.menu_item_recipes'::regclass and conname='menu_item_recipes_sucursal_tenant_fk') then alter table public.menu_item_recipes add constraint menu_item_recipes_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id); end if;
  if not exists (select 1 from pg_constraint where conrelid='public.cash_movements'::regclass and conname='cash_movements_sucursal_tenant_fk') then alter table public.cash_movements add constraint cash_movements_sucursal_tenant_fk foreign key (sucursal_id,tenant_id) references public.saas_sucursales(id,restaurante_id); end if;
end;
$$;

create index if not exists print_jobs_tenant_sucursal_idx on public.print_jobs(tenant_id,sucursal_id,created_at desc);
create index if not exists printer_profiles_tenant_sucursal_idx on public.printer_profiles(tenant_id,sucursal_id);
create index if not exists order_lines_tenant_sucursal_idx on public.order_lines(tenant_id,sucursal_id,created_at desc);
create index if not exists orders_tenant_sucursal_idx on public.orders(tenant_id,sucursal_id,created_at desc);
create index if not exists kitchen_tickets_tenant_sucursal_idx on public.kitchen_tickets(tenant_id,sucursal_id,created_at desc);
create index if not exists staff_sessions_tenant_sucursal_idx on public.staff_sessions(tenant_id,sucursal_id,expires_at);
create index if not exists inventory_items_tenant_sucursal_idx on public.inventory_items(tenant_id,sucursal_id);
create index if not exists inventory_movements_tenant_sucursal_idx on public.inventory_movements(tenant_id,sucursal_id,created_at desc);
create index if not exists menu_item_recipes_tenant_sucursal_idx on public.menu_item_recipes(tenant_id,sucursal_id);
create index if not exists cash_movements_tenant_sucursal_idx on public.cash_movements(tenant_id,sucursal_id,created_at desc);

commit;
