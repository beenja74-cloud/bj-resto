-- ============================================================================
-- 106 · Reconciliación de granularidad multi-tenant
--
-- Corrige residuos históricos de instalaciones anteriores sin mover datos entre
-- restaurantes. Las entidades globales (saas_*, user_roles y seguridad de
-- autenticación) permanecen globales; las entidades operativas quedan ligadas
-- a sucursal_id o derivan la sucursal desde su relación segura.
-- ============================================================================

begin;

-- Los candados son estado efímero. Un candado sin mesa/sucursal ya no puede
-- representar una edición válida y no debe quedar como fila global.
delete from public.table_locks where sucursal_id is null;
alter table public.table_locks
  alter column sucursal_id set not null,
  alter column sucursal_id set default public.pos_local_de_trabajo();

-- Los dos trabajos históricos se pueden resolver por su perfil de impresora.
update public.print_jobs j
   set sucursal_id = p.sucursal_id
  from public.printer_profiles p
 where j.sucursal_id is null
   and j.profile_id = p.id
   and p.sucursal_id is not null;

-- El único terminal legacy sin sucursal pertenece a la instalación histórica
-- principal: la misma sucursal del primer perfil de impresora creado.
update public.payment_terminals t
   set sucursal_id = x.sucursal_id
  from (
    select p.sucursal_id
      from public.printer_profiles p
     where p.sucursal_id is not null
     order by p.created_at asc
     limit 1
  ) x
 where t.sucursal_id is null;

-- Si una instalación no conserva el perfil antiguo, usar la primera sucursal
-- creada como fallback determinista y auditable.
update public.payment_terminals
   set sucursal_id = (select s.id from public.saas_sucursales s order by s.creada asc limit 1)
 where sucursal_id is null;
update public.print_jobs
   set sucursal_id = (select s.id from public.saas_sucursales s order by s.creada asc limit 1)
 where sucursal_id is null;

alter table public.payment_terminals
  alter column sucursal_id set not null,
  alter column sucursal_id set default public.pos_local_de_trabajo();
alter table public.print_jobs
  alter column sucursal_id set not null,
  alter column sucursal_id set default public.pos_local_de_trabajo();

create index if not exists payment_terminals_sucursal_idx
  on public.payment_terminals (sucursal_id, sort);
create index if not exists print_jobs_sucursal_created_idx
  on public.print_jobs (sucursal_id, created_at desc);

-- Tabla legacy de ingredientes: no tiene filas en producción, pero queda
-- preparada para que cualquier nueva receta nazca aislada.
alter table public.menu_item_ingredients
  add column if not exists sucursal_id uuid references public.saas_sucursales(id) on delete cascade;
update public.menu_item_ingredients i
   set sucursal_id = m.sucursal_id
  from public.menu_items m
 where i.sucursal_id is null
   and i.menu_item_id = m.id
   and m.sucursal_id is not null;
alter table public.menu_item_ingredients
  alter column sucursal_id set not null,
  alter column sucursal_id set default public.pos_local_de_trabajo();
create index if not exists menu_item_ingredients_sucursal_idx
  on public.menu_item_ingredients (sucursal_id);
alter table public.menu_item_ingredients enable row level security;
drop policy if exists "receta lee" on public.menu_item_ingredients;
drop policy if exists "receta escribe" on public.menu_item_ingredients;
drop policy if exists "receta edita" on public.menu_item_ingredients;
drop policy if exists "receta borra" on public.menu_item_ingredients;
create policy "receta lee su local" on public.menu_item_ingredients
  for select to anon, authenticated
  using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_authed());
create policy "receta escribe su local" on public.menu_item_ingredients
  for insert to anon, authenticated
  with check (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_can_manage_catalog());
create policy "receta edita su local" on public.menu_item_ingredients
  for update to anon, authenticated
  using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_can_manage_catalog())
  with check (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_can_manage_catalog());
create policy "receta borra su local" on public.menu_item_ingredients
  for delete to anon, authenticated
  using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_can_manage_catalog());

-- Los cobros de autoservicio se leen por el pedido y se escriben sólo por la
-- RPC que deriva la sucursal desde orders; no se acepta insert directo.
alter table public.autoservicio_cobros
  add column if not exists sucursal_id uuid references public.saas_sucursales(id) on delete set null;
update public.autoservicio_cobros c
   set sucursal_id = o.sucursal_id
  from public.orders o
 where c.sucursal_id is null
   and c.order_id = o.id
   and o.sucursal_id is not null;
create index if not exists autoservicio_cobros_sucursal_created_idx
  on public.autoservicio_cobros (sucursal_id, created_at desc);
revoke insert, update, delete on public.autoservicio_cobros from anon, authenticated;
drop policy if exists "autoservicio_cobros_lectura" on public.autoservicio_cobros;
drop policy if exists "autoservicio_cobros_lectura_local" on public.autoservicio_cobros;
create policy "autoservicio cobros lectura local" on public.autoservicio_cobros
  for select to authenticated
  using (public.pos_pertenece_a_sucursal(sucursal_id));

-- La RPC histórica mantiene su contrato, pero guarda siempre el tenant del
-- pedido y nunca depende de una sucursal enviada por el navegador.
drop function if exists public.pos_autoservicio_cobrado_por(text, text, text);
create function public.pos_autoservicio_cobrado_por(
  p_table_code text,
  p_by text default '',
  p_metodo text default 'efectivo'
)
returns integer
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_rows integer := 0;
  v_order uuid;
  v_sucursal uuid;
  v_total numeric := 0;
begin
  select o.id, o.sucursal_id, coalesce(sum(l.qty * l.unit_price), 0)
    into v_order, v_sucursal, v_total
    from public.order_lines l
    join public.orders o on o.id = l.order_id
    join public.restaurant_tables m on m.id = o.table_id
   where upper(m.code) = upper(trim(coalesce(p_table_code, '')))
     and public.pos_pertenece_a_sucursal(o.sucursal_id)
     and coalesce(l.cobro_status, 'na') = 'por_cobrar'
     and coalesce(l.sent, false) = false
     and o.status = 'abierta'
   group by o.id, o.sucursal_id
   limit 1;

  if v_order is null then return 0; end if;

  update public.order_lines l
     set cobro_status = 'pagado', cobro_at = now(), hold_until = now()
   where l.order_id = v_order
     and coalesce(l.cobro_status, 'na') = 'por_cobrar'
     and coalesce(l.sent, false) = false;
  get diagnostics v_rows = row_count;

  if v_rows > 0 then
    insert into public.autoservicio_cobros
      (order_id, table_code, lineas, total, metodo, cobrado_por, sucursal_id)
    values (v_order, upper(trim(coalesce(p_table_code, ''))), v_rows, v_total,
            lower(coalesce(nullif(trim(p_metodo), ''), 'efectivo')),
            nullif(trim(coalesce(p_by, '')), ''), v_sucursal);
    perform public.pos_autoservicio_liberar();
  end if;

  return v_rows;
end;
$$;
revoke all on function public.pos_autoservicio_cobrado_por(text, text, text) from public;
grant execute on function public.pos_autoservicio_cobrado_por(text, text, text) to authenticated, service_role;

commit;
