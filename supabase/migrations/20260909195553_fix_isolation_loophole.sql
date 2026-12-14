-- Fix isolation loophole: remove 'sucursal_id IS NULL' escape clauses
DO $$
DECLARE v_first_sucursal uuid;
BEGIN
  SELECT id INTO v_first_sucursal FROM saas_sucursales ORDER BY creada LIMIT 1;
  IF v_first_sucursal IS NULL THEN RAISE EXCEPTION 'No hay sucursales'; END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'staff' AND column_name = 'sucursal_id') THEN
    UPDATE staff SET sucursal_id = v_first_sucursal WHERE sucursal_id IS NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'menu_categories' AND column_name = 'sucursal_id') THEN
    UPDATE menu_categories SET sucursal_id = v_first_sucursal WHERE sucursal_id IS NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'menu_items' AND column_name = 'sucursal_id') THEN
    UPDATE menu_items SET sucursal_id = v_first_sucursal WHERE sucursal_id IS NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'finance_settings' AND column_name = 'sucursal_id') THEN
    UPDATE finance_settings SET sucursal_id = v_first_sucursal WHERE sucursal_id IS NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'printer_profiles' AND column_name = 'sucursal_id') THEN
    UPDATE printer_profiles SET sucursal_id = v_first_sucursal WHERE sucursal_id IS NULL;
  END IF;
END $$;

-- Enforce NOT NULL on sucursal_id columns
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT table_name FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'sucursal_id' AND is_nullable = 'YES'
  LOOP
    BEGIN
      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN sucursal_id SET NOT NULL', r.table_name);
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'NOT NULL failed on %: %', r.table_name, SQLERRM;
    END;
  END LOOP;
END $$;

-- Replace policies: remove IS NULL escape clause
DO $$
DECLARE t text;
tables_list text[] := ARRAY[
  'autoservicio_decisiones','cash_movements','cash_sessions','finance_settings',
  'inventory_items','inventory_movements','kitchen_tickets','menu_item_recipes',
  'order_line_removals','order_lines','orders','payment_intents','payment_terminals',
  'payments','pos_cliente_visitas','pos_clientes','pos_cupones','print_jobs',
  'printer_profiles','restaurant_tables','sections','shift_handovers','table_locks'
];
BEGIN
  FOREACH t IN ARRAY tables_list LOOP
    IF to_regclass(format('public.%I', t)) IS NULL THEN CONTINUE; END IF;
    BEGIN
      EXECUTE format('DROP POLICY IF EXISTS "solo su local" ON public.%I', t);
      EXECUTE format($f$
        CREATE POLICY "solo su local" ON public.%I
        FOR ALL TO anon, authenticated
        USING (pos_pertenece_a_sucursal(sucursal_id))
        WITH CHECK (pos_pertenece_a_sucursal(sucursal_id))
      $f$, t);
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Policy replace failed on %: %', t, SQLERRM;
    END;
  END LOOP;
END $$;