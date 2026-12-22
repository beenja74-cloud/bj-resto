-- Enforce branch/tenant consistency at both row and relationship level.
-- Historical cross-scope rows are intentionally preserved with NOT VALID FKs;
-- PostgreSQL still enforces those constraints for new writes and key changes.

-- The following entities were missing a direct branch/tenant FK. Benefits tables
-- have no rows today; derive tenant_id server-side before making it mandatory.
DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'pos_cliente_beneficios',
    'pos_cliente_beneficios_otorgados',
    'pos_cliente_descuentos'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_operational_tenant BEFORE INSERT OR UPDATE OF sucursal_id, tenant_id ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_operational_tenant()',
      v_table
    );
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN tenant_id SET NOT NULL', v_table);
  END LOOP;
END;
$$;

CREATE TRIGGER trg_operational_tenant
  BEFORE INSERT OR UPDATE OF sucursal_id, tenant_id ON public.security_alerts
  FOR EACH ROW EXECUTE FUNCTION public.set_operational_tenant();

ALTER TABLE public.security_alerts
  ADD CONSTRAINT security_alerts_scope_pair_check
  CHECK ((sucursal_id IS NULL) = (tenant_id IS NULL)) NOT VALID;

ALTER TABLE public.inventory_deliveries
  ADD CONSTRAINT inventory_deliveries_sucursal_tenant_fk
  FOREIGN KEY (sucursal_id, tenant_id)
  REFERENCES public.saas_sucursales (id, restaurante_id) NOT VALID;
ALTER TABLE public.inventory_delivery_lines
  ADD CONSTRAINT inventory_delivery_lines_sucursal_tenant_fk
  FOREIGN KEY (sucursal_id, tenant_id)
  REFERENCES public.saas_sucursales (id, restaurante_id) NOT VALID;
ALTER TABLE public.inventory_purchase_lines
  ADD CONSTRAINT inventory_purchase_lines_sucursal_tenant_fk
  FOREIGN KEY (sucursal_id, tenant_id)
  REFERENCES public.saas_sucursales (id, restaurante_id) NOT VALID;
ALTER TABLE public.inventory_purchases
  ADD CONSTRAINT inventory_purchases_sucursal_tenant_fk
  FOREIGN KEY (sucursal_id, tenant_id)
  REFERENCES public.saas_sucursales (id, restaurante_id) NOT VALID;
ALTER TABLE public.inventory_suppliers
  ADD CONSTRAINT inventory_suppliers_sucursal_tenant_fk
  FOREIGN KEY (sucursal_id, tenant_id)
  REFERENCES public.saas_sucursales (id, restaurante_id) NOT VALID;
ALTER TABLE public.pos_cliente_beneficios
  ADD CONSTRAINT pos_cliente_beneficios_sucursal_tenant_fk
  FOREIGN KEY (sucursal_id, tenant_id)
  REFERENCES public.saas_sucursales (id, restaurante_id) NOT VALID;
ALTER TABLE public.pos_cliente_beneficios_otorgados
  ADD CONSTRAINT pos_cliente_beneficios_otorgados_sucursal_tenant_fk
  FOREIGN KEY (sucursal_id, tenant_id)
  REFERENCES public.saas_sucursales (id, restaurante_id) NOT VALID;
ALTER TABLE public.pos_cliente_descuentos
  ADD CONSTRAINT pos_cliente_descuentos_sucursal_tenant_fk
  FOREIGN KEY (sucursal_id, tenant_id)
  REFERENCES public.saas_sucursales (id, restaurante_id) NOT VALID;
ALTER TABLE public.security_alerts
  ADD CONSTRAINT security_alerts_sucursal_tenant_fk
  FOREIGN KEY (sucursal_id, tenant_id)
  REFERENCES public.saas_sucursales (id, restaurante_id) NOT VALID;

-- Composite candidate keys let child rows prove that referenced records belong
-- to the same branch and tenant. The primary key on id remains unchanged.
ALTER TABLE public.restaurant_tables
  ADD CONSTRAINT restaurant_tables_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.orders
  ADD CONSTRAINT orders_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.order_lines
  ADD CONSTRAINT order_lines_id_order_scope_key UNIQUE (id, order_id, sucursal_id, tenant_id);
ALTER TABLE public.menu_items
  ADD CONSTRAINT menu_items_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.menu_categories
  ADD CONSTRAINT menu_categories_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.sections
  ADD CONSTRAINT sections_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.staff
  ADD CONSTRAINT staff_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.cash_sessions
  ADD CONSTRAINT cash_sessions_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.cash_movements
  ADD CONSTRAINT cash_movements_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.inventory_items
  ADD CONSTRAINT inventory_items_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.inventory_suppliers
  ADD CONSTRAINT inventory_suppliers_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.inventory_purchases
  ADD CONSTRAINT inventory_purchases_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.inventory_deliveries
  ADD CONSTRAINT inventory_deliveries_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.pos_clientes
  ADD CONSTRAINT pos_clientes_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.pos_cliente_beneficios
  ADD CONSTRAINT pos_cliente_beneficios_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.payment_terminals
  ADD CONSTRAINT payment_terminals_id_scope_key UNIQUE (id, sucursal_id, tenant_id);
ALTER TABLE public.printer_profiles
  ADD CONSTRAINT printer_profiles_id_scope_key UNIQUE (id, sucursal_id, tenant_id);

-- Replace simple foreign keys with same-name composite equivalents. Same-name
-- replacement preserves PostgREST relation labels and delete behavior.
ALTER TABLE public.orders DROP CONSTRAINT orders_table_id_fkey;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_table_id_fkey
  FOREIGN KEY (table_id, sucursal_id, tenant_id)
  REFERENCES public.restaurant_tables (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.orders DROP CONSTRAINT orders_waiter_id_fkey;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_waiter_id_fkey
  FOREIGN KEY (waiter_id, sucursal_id, tenant_id)
  REFERENCES public.staff (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (waiter_id) NOT VALID;

ALTER TABLE public.restaurant_tables DROP CONSTRAINT restaurant_tables_section_id_fkey;
ALTER TABLE public.restaurant_tables
  ADD CONSTRAINT restaurant_tables_section_id_fkey
  FOREIGN KEY (section_id, sucursal_id, tenant_id)
  REFERENCES public.sections (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (section_id) NOT VALID;

ALTER TABLE public.restaurant_tables DROP CONSTRAINT restaurant_tables_waiter_id_fkey;
ALTER TABLE public.restaurant_tables
  ADD CONSTRAINT restaurant_tables_waiter_id_fkey
  FOREIGN KEY (waiter_id, sucursal_id, tenant_id)
  REFERENCES public.staff (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (waiter_id) NOT VALID;

ALTER TABLE public.order_lines DROP CONSTRAINT order_lines_order_id_fkey;
ALTER TABLE public.order_lines
  ADD CONSTRAINT order_lines_order_id_fkey
  FOREIGN KEY (order_id, sucursal_id, tenant_id)
  REFERENCES public.orders (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.order_lines DROP CONSTRAINT order_lines_item_id_fkey;
ALTER TABLE public.order_lines
  ADD CONSTRAINT order_lines_item_id_fkey
  FOREIGN KEY (item_id, sucursal_id, tenant_id)
  REFERENCES public.menu_items (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (item_id) NOT VALID;

ALTER TABLE public.kitchen_tickets DROP CONSTRAINT kitchen_tickets_order_id_fkey;
ALTER TABLE public.kitchen_tickets
  ADD CONSTRAINT kitchen_tickets_order_id_fkey
  FOREIGN KEY (order_id, sucursal_id, tenant_id)
  REFERENCES public.orders (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.order_line_removals DROP CONSTRAINT order_line_removals_order_id_fkey;
ALTER TABLE public.order_line_removals
  ADD CONSTRAINT order_line_removals_order_id_fkey
  FOREIGN KEY (order_id, sucursal_id, tenant_id)
  REFERENCES public.orders (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.order_line_removals
  ADD CONSTRAINT order_line_removals_line_scope_fk
  FOREIGN KEY (line_id, order_id, sucursal_id, tenant_id)
  REFERENCES public.order_lines (id, order_id, sucursal_id, tenant_id)
  ON DELETE SET NULL (line_id) NOT VALID;

ALTER TABLE public.payments DROP CONSTRAINT payments_order_id_fkey;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_order_id_fkey
  FOREIGN KEY (order_id, sucursal_id, tenant_id)
  REFERENCES public.orders (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (order_id) NOT VALID;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_cash_session_scope_fk
  FOREIGN KEY (cash_session_id, sucursal_id, tenant_id)
  REFERENCES public.cash_sessions (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (cash_session_id) NOT VALID;

ALTER TABLE public.cash_movements DROP CONSTRAINT cash_movements_session_id_fkey;
ALTER TABLE public.cash_movements
  ADD CONSTRAINT cash_movements_session_id_fkey
  FOREIGN KEY (session_id, sucursal_id, tenant_id)
  REFERENCES public.cash_sessions (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.inventory_movements DROP CONSTRAINT inventory_movements_inventory_item_id_fkey;
ALTER TABLE public.inventory_movements
  ADD CONSTRAINT inventory_movements_inventory_item_id_fkey
  FOREIGN KEY (inventory_item_id, sucursal_id, tenant_id)
  REFERENCES public.inventory_items (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.inventory_purchases DROP CONSTRAINT inventory_purchases_supplier_id_fkey;
ALTER TABLE public.inventory_purchases
  ADD CONSTRAINT inventory_purchases_supplier_id_fkey
  FOREIGN KEY (supplier_id, sucursal_id, tenant_id)
  REFERENCES public.inventory_suppliers (id, sucursal_id, tenant_id)
  ON DELETE RESTRICT NOT VALID;

ALTER TABLE public.inventory_deliveries DROP CONSTRAINT inventory_deliveries_supplier_id_fkey;
ALTER TABLE public.inventory_deliveries
  ADD CONSTRAINT inventory_deliveries_supplier_id_fkey
  FOREIGN KEY (supplier_id, sucursal_id, tenant_id)
  REFERENCES public.inventory_suppliers (id, sucursal_id, tenant_id)
  ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.inventory_deliveries DROP CONSTRAINT inventory_deliveries_purchase_id_fkey;
ALTER TABLE public.inventory_deliveries
  ADD CONSTRAINT inventory_deliveries_purchase_id_fkey
  FOREIGN KEY (purchase_id, sucursal_id, tenant_id)
  REFERENCES public.inventory_purchases (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (purchase_id) NOT VALID;

ALTER TABLE public.inventory_purchase_lines DROP CONSTRAINT inventory_purchase_lines_purchase_id_fkey;
ALTER TABLE public.inventory_purchase_lines
  ADD CONSTRAINT inventory_purchase_lines_purchase_id_fkey
  FOREIGN KEY (purchase_id, sucursal_id, tenant_id)
  REFERENCES public.inventory_purchases (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;
ALTER TABLE public.inventory_purchase_lines DROP CONSTRAINT inventory_purchase_lines_inventory_item_id_fkey;
ALTER TABLE public.inventory_purchase_lines
  ADD CONSTRAINT inventory_purchase_lines_inventory_item_id_fkey
  FOREIGN KEY (inventory_item_id, sucursal_id, tenant_id)
  REFERENCES public.inventory_items (id, sucursal_id, tenant_id)
  ON DELETE RESTRICT NOT VALID;

ALTER TABLE public.inventory_delivery_lines DROP CONSTRAINT inventory_delivery_lines_delivery_id_fkey;
ALTER TABLE public.inventory_delivery_lines
  ADD CONSTRAINT inventory_delivery_lines_delivery_id_fkey
  FOREIGN KEY (delivery_id, sucursal_id, tenant_id)
  REFERENCES public.inventory_deliveries (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;
ALTER TABLE public.inventory_delivery_lines DROP CONSTRAINT inventory_delivery_lines_inventory_item_id_fkey;
ALTER TABLE public.inventory_delivery_lines
  ADD CONSTRAINT inventory_delivery_lines_inventory_item_id_fkey
  FOREIGN KEY (inventory_item_id, sucursal_id, tenant_id)
  REFERENCES public.inventory_items (id, sucursal_id, tenant_id)
  ON DELETE RESTRICT NOT VALID;

ALTER TABLE public.menu_items DROP CONSTRAINT menu_items_category_id_fkey;
ALTER TABLE public.menu_items
  ADD CONSTRAINT menu_items_category_id_fkey
  FOREIGN KEY (category_id, sucursal_id, tenant_id)
  REFERENCES public.menu_categories (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (category_id) NOT VALID;

ALTER TABLE public.menu_item_ingredients DROP CONSTRAINT menu_item_ingredients_menu_item_id_fkey;
ALTER TABLE public.menu_item_ingredients
  ADD CONSTRAINT menu_item_ingredients_menu_item_id_fkey
  FOREIGN KEY (menu_item_id, sucursal_id, tenant_id)
  REFERENCES public.menu_items (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;
ALTER TABLE public.menu_item_ingredients DROP CONSTRAINT menu_item_ingredients_inventory_item_id_fkey;
ALTER TABLE public.menu_item_ingredients
  ADD CONSTRAINT menu_item_ingredients_inventory_item_id_fkey
  FOREIGN KEY (inventory_item_id, sucursal_id, tenant_id)
  REFERENCES public.inventory_items (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.menu_item_recipes DROP CONSTRAINT menu_item_recipes_item_id_fkey;
ALTER TABLE public.menu_item_recipes
  ADD CONSTRAINT menu_item_recipes_item_id_fkey
  FOREIGN KEY (item_id, sucursal_id, tenant_id)
  REFERENCES public.menu_items (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;
ALTER TABLE public.menu_item_recipes DROP CONSTRAINT menu_item_recipes_inventory_item_id_fkey;
ALTER TABLE public.menu_item_recipes
  ADD CONSTRAINT menu_item_recipes_inventory_item_id_fkey
  FOREIGN KEY (inventory_item_id, sucursal_id, tenant_id)
  REFERENCES public.inventory_items (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.pos_cliente_beneficios_otorgados DROP CONSTRAINT pos_cliente_beneficios_otorgados_beneficio_id_fkey;
ALTER TABLE public.pos_cliente_beneficios_otorgados
  ADD CONSTRAINT pos_cliente_beneficios_otorgados_beneficio_id_fkey
  FOREIGN KEY (beneficio_id, sucursal_id, tenant_id)
  REFERENCES public.pos_cliente_beneficios (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;
ALTER TABLE public.pos_cliente_beneficios_otorgados DROP CONSTRAINT pos_cliente_beneficios_otorgados_cliente_id_fkey;
ALTER TABLE public.pos_cliente_beneficios_otorgados
  ADD CONSTRAINT pos_cliente_beneficios_otorgados_cliente_id_fkey
  FOREIGN KEY (cliente_id, sucursal_id, tenant_id)
  REFERENCES public.pos_clientes (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.pos_cliente_descuentos DROP CONSTRAINT pos_cliente_descuentos_cliente_id_fkey;
ALTER TABLE public.pos_cliente_descuentos
  ADD CONSTRAINT pos_cliente_descuentos_cliente_id_fkey
  FOREIGN KEY (cliente_id, sucursal_id, tenant_id)
  REFERENCES public.pos_clientes (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.pos_clientes DROP CONSTRAINT pos_clientes_recomendado_por_fkey;
ALTER TABLE public.pos_clientes
  ADD CONSTRAINT pos_clientes_recomendado_por_fkey
  FOREIGN KEY (recomendado_por, sucursal_id, tenant_id)
  REFERENCES public.pos_clientes (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (recomendado_por) NOT VALID;
ALTER TABLE public.pos_cliente_visitas DROP CONSTRAINT pos_cliente_visitas_cliente_id_fkey;
ALTER TABLE public.pos_cliente_visitas
  ADD CONSTRAINT pos_cliente_visitas_cliente_id_fkey
  FOREIGN KEY (cliente_id, sucursal_id, tenant_id)
  REFERENCES public.pos_clientes (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE public.payment_intents DROP CONSTRAINT payment_intents_terminal_id_fkey;
ALTER TABLE public.payment_intents
  ADD CONSTRAINT payment_intents_terminal_id_fkey
  FOREIGN KEY (terminal_id, sucursal_id, tenant_id)
  REFERENCES public.payment_terminals (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (terminal_id) NOT VALID;

ALTER TABLE public.print_jobs DROP CONSTRAINT print_jobs_profile_id_fkey;
ALTER TABLE public.print_jobs
  ADD CONSTRAINT print_jobs_profile_id_fkey
  FOREIGN KEY (profile_id, sucursal_id, tenant_id)
  REFERENCES public.printer_profiles (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (profile_id) NOT VALID;

ALTER TABLE public.shift_handovers DROP CONSTRAINT shift_handovers_session_id_fkey;
ALTER TABLE public.shift_handovers
  ADD CONSTRAINT shift_handovers_session_id_fkey
  FOREIGN KEY (session_id, sucursal_id, tenant_id)
  REFERENCES public.cash_sessions (id, sucursal_id, tenant_id)
  ON DELETE SET NULL (session_id) NOT VALID;

ALTER TABLE public.staff_contactos DROP CONSTRAINT staff_contactos_staff_id_fkey;
ALTER TABLE public.staff_contactos
  ADD CONSTRAINT staff_contactos_staff_id_fkey
  FOREIGN KEY (staff_id, sucursal_id, tenant_id)
  REFERENCES public.staff (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;
ALTER TABLE public.staff_sessions DROP CONSTRAINT staff_sessions_staff_id_fkey;
ALTER TABLE public.staff_sessions
  ADD CONSTRAINT staff_sessions_staff_id_fkey
  FOREIGN KEY (staff_id, sucursal_id, tenant_id)
  REFERENCES public.staff (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;
ALTER TABLE public.staff_weekly_shifts DROP CONSTRAINT staff_weekly_shifts_staff_id_fkey;
ALTER TABLE public.staff_weekly_shifts
  ADD CONSTRAINT staff_weekly_shifts_staff_id_fkey
  FOREIGN KEY (staff_id, sucursal_id, tenant_id)
  REFERENCES public.staff (id, sucursal_id, tenant_id)
  ON DELETE CASCADE NOT VALID;

-- Validate every clean relationship. Two historical mismatches are deliberately
-- grandfathered: one old table/waiter assignment and one order-line removal.
ALTER TABLE public.security_alerts VALIDATE CONSTRAINT security_alerts_scope_pair_check;
ALTER TABLE public.inventory_deliveries VALIDATE CONSTRAINT inventory_deliveries_sucursal_tenant_fk;
ALTER TABLE public.inventory_delivery_lines VALIDATE CONSTRAINT inventory_delivery_lines_sucursal_tenant_fk;
ALTER TABLE public.inventory_purchase_lines VALIDATE CONSTRAINT inventory_purchase_lines_sucursal_tenant_fk;
ALTER TABLE public.inventory_purchases VALIDATE CONSTRAINT inventory_purchases_sucursal_tenant_fk;
ALTER TABLE public.inventory_suppliers VALIDATE CONSTRAINT inventory_suppliers_sucursal_tenant_fk;
ALTER TABLE public.pos_cliente_beneficios VALIDATE CONSTRAINT pos_cliente_beneficios_sucursal_tenant_fk;
ALTER TABLE public.pos_cliente_beneficios_otorgados VALIDATE CONSTRAINT pos_cliente_beneficios_otorgados_sucursal_tenant_fk;
ALTER TABLE public.pos_cliente_descuentos VALIDATE CONSTRAINT pos_cliente_descuentos_sucursal_tenant_fk;
ALTER TABLE public.security_alerts VALIDATE CONSTRAINT security_alerts_sucursal_tenant_fk;
ALTER TABLE public.orders VALIDATE CONSTRAINT orders_table_id_fkey;
ALTER TABLE public.orders VALIDATE CONSTRAINT orders_waiter_id_fkey;
ALTER TABLE public.restaurant_tables VALIDATE CONSTRAINT restaurant_tables_section_id_fkey;
ALTER TABLE public.order_lines VALIDATE CONSTRAINT order_lines_order_id_fkey;
ALTER TABLE public.order_lines VALIDATE CONSTRAINT order_lines_item_id_fkey;
ALTER TABLE public.kitchen_tickets VALIDATE CONSTRAINT kitchen_tickets_order_id_fkey;
ALTER TABLE public.order_line_removals VALIDATE CONSTRAINT order_line_removals_line_scope_fk;
ALTER TABLE public.payments VALIDATE CONSTRAINT payments_order_id_fkey;
ALTER TABLE public.payments VALIDATE CONSTRAINT payments_cash_session_scope_fk;
ALTER TABLE public.cash_movements VALIDATE CONSTRAINT cash_movements_session_id_fkey;
ALTER TABLE public.inventory_movements VALIDATE CONSTRAINT inventory_movements_inventory_item_id_fkey;
ALTER TABLE public.inventory_purchases VALIDATE CONSTRAINT inventory_purchases_supplier_id_fkey;
ALTER TABLE public.inventory_deliveries VALIDATE CONSTRAINT inventory_deliveries_supplier_id_fkey;
ALTER TABLE public.inventory_deliveries VALIDATE CONSTRAINT inventory_deliveries_purchase_id_fkey;
ALTER TABLE public.inventory_purchase_lines VALIDATE CONSTRAINT inventory_purchase_lines_purchase_id_fkey;
ALTER TABLE public.inventory_purchase_lines VALIDATE CONSTRAINT inventory_purchase_lines_inventory_item_id_fkey;
ALTER TABLE public.inventory_delivery_lines VALIDATE CONSTRAINT inventory_delivery_lines_delivery_id_fkey;
ALTER TABLE public.inventory_delivery_lines VALIDATE CONSTRAINT inventory_delivery_lines_inventory_item_id_fkey;
ALTER TABLE public.menu_items VALIDATE CONSTRAINT menu_items_category_id_fkey;
ALTER TABLE public.menu_item_ingredients VALIDATE CONSTRAINT menu_item_ingredients_menu_item_id_fkey;
ALTER TABLE public.menu_item_ingredients VALIDATE CONSTRAINT menu_item_ingredients_inventory_item_id_fkey;
ALTER TABLE public.menu_item_recipes VALIDATE CONSTRAINT menu_item_recipes_item_id_fkey;
ALTER TABLE public.menu_item_recipes VALIDATE CONSTRAINT menu_item_recipes_inventory_item_id_fkey;
ALTER TABLE public.pos_cliente_beneficios_otorgados VALIDATE CONSTRAINT pos_cliente_beneficios_otorgados_beneficio_id_fkey;
ALTER TABLE public.pos_cliente_beneficios_otorgados VALIDATE CONSTRAINT pos_cliente_beneficios_otorgados_cliente_id_fkey;
ALTER TABLE public.pos_cliente_descuentos VALIDATE CONSTRAINT pos_cliente_descuentos_cliente_id_fkey;
ALTER TABLE public.pos_clientes VALIDATE CONSTRAINT pos_clientes_recomendado_por_fkey;
ALTER TABLE public.pos_cliente_visitas VALIDATE CONSTRAINT pos_cliente_visitas_cliente_id_fkey;
ALTER TABLE public.payment_intents VALIDATE CONSTRAINT payment_intents_terminal_id_fkey;
ALTER TABLE public.print_jobs VALIDATE CONSTRAINT print_jobs_profile_id_fkey;
ALTER TABLE public.shift_handovers VALIDATE CONSTRAINT shift_handovers_session_id_fkey;
ALTER TABLE public.staff_contactos VALIDATE CONSTRAINT staff_contactos_staff_id_fkey;
ALTER TABLE public.staff_sessions VALIDATE CONSTRAINT staff_sessions_staff_id_fkey;
ALTER TABLE public.staff_weekly_shifts VALIDATE CONSTRAINT staff_weekly_shifts_staff_id_fkey;
