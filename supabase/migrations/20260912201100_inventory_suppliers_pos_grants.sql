-- El POS usa la sesión staff por token sobre el rol anon; mantiene RLS por sucursal.
grant select on table public.inventory_suppliers, public.inventory_purchases, public.inventory_purchase_lines, public.inventory_deliveries, public.inventory_delivery_lines to anon;
do $$ declare t text; begin foreach t in array array['inventory_suppliers','inventory_purchases','inventory_purchase_lines','inventory_deliveries','inventory_delivery_lines'] loop execute format('drop policy if exists "inventory branch isolation anon" on public.%I',t); execute format('create policy "inventory branch isolation anon" on public.%I for select to anon using (public.pos_pertenece_a_sucursal(sucursal_id) and public.pos_session_can_view(''inventario''))',t); end loop; end $$;
grant execute on function public.inventory_supplier_save(uuid,uuid,text,text,text,text,text,text,text,text,boolean) to anon;
grant execute on function public.inventory_supplier_delete(uuid,uuid) to anon;
grant execute on function public.inventory_purchase_create(uuid,uuid,jsonb,text,text,text) to anon;
grant execute on function public.inventory_purchase_receive(uuid,uuid,text,text,text) to anon;
