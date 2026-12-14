-- ============================================================================
-- 78 · Datos de prueba para dos restaurantes completos
--
-- Qué deja listo (para probar el flujo a mano, de punta a punta):
--   · 2 restaurantes con 1 sucursal cada uno, encendidos y con 30 días pagados
--     (aparecen de inmediato en el panel /saas y pueden operar hoy)
--   · Sectores y mesas propias de cada local
--   · Carta con precios (entradas, fondos, postres y bebidas) por local
--   · Equipo de cada local: dueño/administrador, cajero, dos garzones y cocina
--   · MISMO PIN de prueba para todos: 123456
--     (el PIN se busca sólo entre el personal de la sucursal desde la que se
--      entra, así que repetirlo en los dos locales no genera confusión)
--
-- Requiere: haber corrido 01 a 77.
-- Idempotente: se puede volver a ejecutar; no duplica nada.
--
-- ⚠️ Es una base de PRUEBAS. No lo corras en la base de un cliente real.
-- ============================================================================

do $$
declare
  v_pin        text := '123456';
  v_locales    jsonb := $json$
  [
    {"restaurante":"Prueba Uno · Sabor Andino","sucursal":"Casa matriz","slug":"prueba-uno",
     "precio":5000,"prefijo":"U"},
    {"restaurante":"Prueba Dos · Pizzería Nonna","sucursal":"Centro","slug":"prueba-dos",
     "precio":4000,"prefijo":"D"}
  ]
  $json$;
  v_carta      jsonb := $json$
  [
    {"cat":"Entradas","sort":1,"station":"cocina","items":[
      {"name":"Empanada de pino","price":4500},
      {"name":"Sopaipillas con pebre","price":4000},
      {"name":"Ceviche de reineta","price":8500}
    ]},
    {"cat":"Fondos","sort":2,"station":"cocina","items":[
      {"name":"Lomo a lo pobre","price":14500},
      {"name":"Cazuela de vacuno","price":10500},
      {"name":"Reineta a la plancha","price":12500},
      {"name":"Pastel de choclo","price":9500}
    ]},
    {"cat":"Postres","sort":3,"station":"cocina","items":[
      {"name":"Leche asada","price":4500},
      {"name":"Mote con huesillos","price":4500}
    ]},
    {"cat":"Bebidas","sort":4,"station":"barra","items":[
      {"name":"Bebida en lata","price":2500},
      {"name":"Jugo natural","price":3500},
      {"name":"Agua mineral","price":2000},
      {"name":"Café","price":2800},
      {"name":"Cerveza artesanal","price":5500}
    ]}
  ]
  $json$;
  v_equipo     jsonb := $json$
  [
    {"nombre":"Dueño de prueba","rol":"admin","views":["mesas","caja","caja_propia","cocina","inventario","inventario_ver","menu","carta","propinas","premios","cortes","dashboard","finanzas","impresoras","logs"]},
    {"nombre":"Cajero de prueba","rol":"garzon","views":["mesas","caja","carta","propinas","cortes"]},
    {"nombre":"Garzón Ana","rol":"garzon","views":["mesas","carta","propinas","premios"]},
    {"nombre":"Garzón Luis","rol":"garzon","views":["mesas","carta","propinas","premios"]},
    {"nombre":"Cocina de prueba","rol":"cocina","views":["cocina","carta","inventario_ver"]}
  ]
  $json$;
  v_local      jsonb;
  v_cat        jsonb;
  v_item       jsonb;
  v_persona    jsonb;
  v_rest_id    uuid;
  v_suc_id     uuid;
  v_sec_id     uuid;
  v_cat_id     uuid;
  v_prefijo    text;
  n            integer;
begin
  for v_local in select * from jsonb_array_elements(v_locales) loop
    v_prefijo := v_local->>'prefijo';

    -- ── Restaurante y sucursal ──────────────────────────────────────────────
    select r.id into v_rest_id
      from public.saas_restaurantes r
     where r.nombre = v_local->>'restaurante';
    if v_rest_id is null then
      insert into public.saas_restaurantes (nombre, contacto)
      values (v_local->>'restaurante', 'pruebas@bjresto.cl')
      returning id into v_rest_id;
    end if;

    select s.id into v_suc_id
      from public.saas_sucursales s
     where s.slug = v_local->>'slug';
    if v_suc_id is null then
      insert into public.saas_sucursales (restaurante_id, nombre, slug, precio_dia, activa)
      values (v_rest_id, v_local->>'sucursal', v_local->>'slug',
              (v_local->>'precio')::int, true)
      returning id into v_suc_id;
    else
      update public.saas_sucursales set activa = true where id = v_suc_id;
    end if;

    -- 30 días pagados desde hoy, para que el local pueda operar sin bloqueos.
    insert into public.saas_dias (sucursal_id, fecha, origen, monto, nota)
    select v_suc_id, (current_date + d), 'prueba', 0, 'Datos de prueba (78)'
      from generate_series(0, 29) as d
    on conflict (sucursal_id, fecha) do nothing;

    -- ── Sectores y mesas ────────────────────────────────────────────────────
    select se.id into v_sec_id
      from public.sections se
     where se.sucursal_id = v_suc_id and se.name = 'Salón';
    if v_sec_id is null then
      insert into public.sections (name, sort, sucursal_id)
      values ('Salón', 1, v_suc_id)
      returning id into v_sec_id;
    end if;

    for n in 1..6 loop
      insert into public.restaurant_tables (code, section_id, seats, sucursal_id)
      values (v_prefijo || 'S' || n, v_sec_id, 4, v_suc_id)
      on conflict (code) do nothing;
    end loop;

    select se.id into v_sec_id
      from public.sections se
     where se.sucursal_id = v_suc_id and se.name = 'Terraza';
    if v_sec_id is null then
      insert into public.sections (name, sort, sucursal_id)
      values ('Terraza', 2, v_suc_id)
      returning id into v_sec_id;
    end if;

    for n in 1..4 loop
      insert into public.restaurant_tables (code, section_id, seats, sucursal_id)
      values (v_prefijo || 'T' || n, v_sec_id, 2, v_suc_id)
      on conflict (code) do nothing;
    end loop;

    -- ── Carta con precios ───────────────────────────────────────────────────
    for v_cat in select * from jsonb_array_elements(v_carta) loop
      select c.id into v_cat_id
        from public.menu_categories c
       where c.sucursal_id = v_suc_id and c.name = v_cat->>'cat';
      if v_cat_id is null then
        insert into public.menu_categories (name, sort, sucursal_id)
        values (v_cat->>'cat', (v_cat->>'sort')::int, v_suc_id)
        returning id into v_cat_id;
      end if;

      for v_item in select * from jsonb_array_elements(v_cat->'items') loop
        if not exists (
          select 1 from public.menu_items i
           where i.sucursal_id = v_suc_id and i.name = v_item->>'name'
        ) then
          insert into public.menu_items
            (name, category_id, price, station, available, sucursal_id)
          values (v_item->>'name', v_cat_id, (v_item->>'price')::int,
                  v_cat->>'station', true, v_suc_id);
        end if;
      end loop;
    end loop;

    -- ── Equipo del local (todos con el mismo PIN de prueba) ─────────────────
    for v_persona in select * from jsonb_array_elements(v_equipo) loop
      if exists (
        select 1 from public.staff s
         where s.sucursal_id = v_suc_id and s.name = v_persona->>'nombre'
      ) then
        update public.staff
           set active = true,
               role = (v_persona->>'rol')::public.app_role,
               views = (select array_agg(x) from jsonb_array_elements_text(v_persona->'views') x),
               pin_hash = extensions.crypt(v_pin, extensions.gen_salt('bf'))
         where sucursal_id = v_suc_id and name = v_persona->>'nombre';
      else
        insert into public.staff (name, role, views, active, pin_hash, sucursal_id)
        values (
          v_persona->>'nombre',
          (v_persona->>'rol')::public.app_role,
          (select array_agg(x) from jsonb_array_elements_text(v_persona->'views') x),
          true,
          extensions.crypt(v_pin, extensions.gen_salt('bf')),
          v_suc_id
        );
      end if;
    end loop;

    -- La carta pública de cada local necesita su fila de estilo.
    insert into public.carta_theme (sucursal_id) values (v_suc_id)
    on conflict (sucursal_id) do nothing;
  end loop;
end;
$$;

-- ============================================================================
-- Cómo probar a mano después de correr este archivo:
--   1. Entra a /saas con tu correo del equipo: verás los dos restaurantes de
--      prueba con el día activado (botón verde «Día activado»).
--   2. Aprieta «Entrar» en uno de ellos → el panel abre ese local.
--   3. En una tablet/pestaña aparte abre /ingreso y escribe el PIN 123456:
--      entrarás con el personal de la sucursal activa.
--   4. Carta pública de cada local: /carta/prueba-uno y /carta/prueba-dos
--
-- Para borrar los datos de prueba (borra también sus ventas):
--   delete from public.saas_restaurantes
--    where nombre in ('Prueba Uno · Sabor Andino', 'Prueba Dos · Pizzería Nonna');
-- ============================================================================
