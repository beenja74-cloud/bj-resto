-- ============================================================================
-- 81 · Cuatro restaurantes de prueba, cada uno con su propia carta
--
-- Para qué sirve: ver de un vistazo que la separación entre locales funciona.
-- Cada uno queda con cocina, colores, textos, precios, mesas e insumos
-- distintos, así cualquier "fuga" de datos entre locales salta a la vista.
--
--   /carta/prueba-uno    ⛰️  Sabor Andino      · cocina chilena (tonos tierra)
--   /carta/prueba-dos    🍕  Pizzería Nonna    · pizzas y pastas (rojo/verde)
--   /carta/prueba-tres   🍣  Sushi Kawa        · sushi y ramen (azul noche)
--   /carta/prueba-cuatro 🌮  Taquería El Fuego · tacos y birria (naranja)
--
-- Este archivo es autosuficiente: crea el restaurante, la sucursal, los días
-- pagados, sectores y mesas, el equipo (PIN de prueba 123456), la cara de la
-- carta pública, la carta con precios y costos, la bodega y las recetas.
--
-- Requiere: haber corrido 01 a 80.
-- Idempotente: se puede volver a ejecutar; no duplica nada. Los platos que ya
-- no están en la carta nueva no se borran (pueden tener ventas): quedan
-- marcados como no disponibles.
--
-- ⚠️ Es una base de PRUEBAS. No lo corras en la base de un cliente real.
-- ============================================================================

do $$
declare
  v_pin text := '123456';
  v_equipo jsonb := $json$
  [
    {"nombre":"Dueño","rol":"admin","views":["mesas","caja","caja_propia","cocina","inventario","inventario_ver","menu","carta","propinas","premios","cortes","dashboard","finanzas","impresoras","logs"]},
    {"nombre":"Cajero","rol":"garzon","views":["mesas","caja","carta","propinas","cortes"]},
    {"nombre":"Garzón Ana","rol":"garzon","views":["mesas","carta","propinas","premios"]},
    {"nombre":"Garzón Luis","rol":"garzon","views":["mesas","carta","propinas","premios"]},
    {"nombre":"Cocina","rol":"cocina","views":["cocina","carta","inventario_ver"]}
  ]
  $json$;

  v_locales jsonb := $json$
  [
    {
      "slug": "prueba-uno",
      "restaurante": "Prueba Uno · Sabor Andino",
      "sucursal": "Casa matriz",
      "precio": 5000,
      "prefijo": "U",
      "theme": {
        "accent": "butter", "brand_hex": "#B4552D", "corner": "suave",
        "animation": "flotar", "emoji": "⛰️", "title": "Sabor Andino",
        "tagline": "Cocina chilena de olla · Casa matriz",
        "header_badge": "Cocina casera",
        "greeting": "¡Bienvenidos a la mesa andina! 🤎",
        "footer": "Gracias por compartir nuestra olla. ¡Vuelve pronto! 🫕",
        "bg_mode": "gradiente",
        "bg_gradient": "linear-gradient(135deg, #fff1b8, #ffb37a, #b4552d)",
        "bg_overlay": 60, "coupon_code_prefix": "AND"
      },
      "carta": [
        {"cat":"Entradas","sort":1,"station":"cocina","items":[
          {"name":"Empanada de pino","price":4900,"cost":1800},
          {"name":"Sopaipillas con pebre","price":4200,"cost":1200},
          {"name":"Ceviche de reineta","price":8900,"cost":3600}
        ]},
        {"cat":"Fondos","sort":2,"station":"cocina","items":[
          {"name":"Lomo a lo pobre","price":15900,"cost":6800},
          {"name":"Cazuela de vacuno","price":11200,"cost":4300},
          {"name":"Pastel de choclo","price":9900,"cost":3500}
        ]},
        {"cat":"Postres","sort":3,"station":"cocina","items":[
          {"name":"Leche asada","price":4600,"cost":1300},
          {"name":"Mote con huesillos","price":4300,"cost":1100}
        ]},
        {"cat":"Bebidas","sort":4,"station":"barra","items":[
          {"name":"Jugo natural","price":3600,"cost":1200},
          {"name":"Café de grano","price":2900,"cost":800},
          {"name":"Terremoto","price":5900,"cost":1900}
        ]}
      ],
      "insumos": [
        {"name":"Carne de vacuno","area":"Frío","unit":"kg","stock":25,"min":5,"par":30},
        {"name":"Reineta","area":"Frío","unit":"kg","stock":12,"min":3,"par":15},
        {"name":"Choclo molido","area":"Frío","unit":"kg","stock":18,"min":4,"par":20},
        {"name":"Papas","area":"Seco","unit":"kg","stock":40,"min":10,"par":50},
        {"name":"Harina","area":"Seco","unit":"kg","stock":30,"min":8,"par":40},
        {"name":"Huesillos","area":"Seco","unit":"kg","stock":8,"min":2,"par":10},
        {"name":"Café en grano","area":"Seco","unit":"kg","stock":5,"min":1,"par":6}
      ],
      "recetas": [
        {"item":"Empanada de pino","insumo":"Carne de vacuno","qty":0.08},
        {"item":"Empanada de pino","insumo":"Harina","qty":0.12},
        {"item":"Sopaipillas con pebre","insumo":"Harina","qty":0.15},
        {"item":"Ceviche de reineta","insumo":"Reineta","qty":0.18},
        {"item":"Lomo a lo pobre","insumo":"Carne de vacuno","qty":0.25},
        {"item":"Lomo a lo pobre","insumo":"Papas","qty":0.3},
        {"item":"Cazuela de vacuno","insumo":"Carne de vacuno","qty":0.2},
        {"item":"Pastel de choclo","insumo":"Choclo molido","qty":0.35},
        {"item":"Mote con huesillos","insumo":"Huesillos","qty":0.08},
        {"item":"Café de grano","insumo":"Café en grano","qty":0.015}
      ]
    },
    {
      "slug": "prueba-dos",
      "restaurante": "Prueba Dos · Pizzería Nonna",
      "sucursal": "Centro",
      "precio": 4000,
      "prefijo": "D",
      "theme": {
        "accent": "coral", "brand_hex": "#9C1B2E", "corner": "redondo",
        "animation": "rebote", "emoji": "🍕", "title": "Pizzería Nonna",
        "tagline": "Masa madre y horno de piedra · Centro",
        "header_badge": "Horno de piedra",
        "greeting": "Benvenuti! La nonna ya prendió el horno 🔥",
        "footer": "Grazie mille · te esperamos con otra porción 🍅",
        "bg_mode": "gradiente",
        "bg_gradient": "linear-gradient(135deg, #f7f3e8, #8fc98a, #9c1b2e)",
        "bg_overlay": 65, "coupon_code_prefix": "NON"
      },
      "carta": [
        {"cat":"Antipasti","sort":1,"station":"cocina","items":[
          {"name":"Bruschetta al pomodoro","price":5200,"cost":1600},
          {"name":"Focaccia con romero","price":4600,"cost":1200},
          {"name":"Burrata con albahaca","price":8900,"cost":4100}
        ]},
        {"cat":"Pizzas","sort":2,"station":"cocina","items":[
          {"name":"Pizza Margherita","price":11900,"cost":4200},
          {"name":"Pizza Napolitana","price":13500,"cost":5100},
          {"name":"Pizza Quattro Formaggi","price":14900,"cost":6300}
        ]},
        {"cat":"Pastas","sort":3,"station":"cocina","items":[
          {"name":"Lasagna de la nonna","price":13900,"cost":5400},
          {"name":"Fettuccine al pesto","price":11500,"cost":3900}
        ]},
        {"cat":"Dolci","sort":4,"station":"cocina","items":[
          {"name":"Tiramisú","price":5400,"cost":1900},
          {"name":"Panna cotta","price":4900,"cost":1500}
        ]},
        {"cat":"Bebidas","sort":5,"station":"barra","items":[
          {"name":"Limonada de la casa","price":3900,"cost":1100},
          {"name":"Espresso","price":2600,"cost":700},
          {"name":"Copa de vino tinto","price":6500,"cost":2400}
        ]}
      ],
      "insumos": [
        {"name":"Harina 00","area":"Seco","unit":"kg","stock":60,"min":15,"par":80},
        {"name":"Salsa de tomate","area":"Seco","unit":"litros","stock":30,"min":8,"par":40},
        {"name":"Mozzarella","area":"Frío","unit":"kg","stock":22,"min":6,"par":30},
        {"name":"Gorgonzola","area":"Frío","unit":"kg","stock":6,"min":2,"par":8},
        {"name":"Albahaca fresca","area":"Frío","unit":"kg","stock":3,"min":1,"par":4},
        {"name":"Pasta fresca","area":"Frío","unit":"kg","stock":14,"min":4,"par":18},
        {"name":"Queso mascarpone","area":"Frío","unit":"kg","stock":5,"min":2,"par":7},
        {"name":"Vino tinto","area":"Barra","unit":"litros","stock":18,"min":5,"par":24}
      ],
      "recetas": [
        {"item":"Bruschetta al pomodoro","insumo":"Harina 00","qty":0.08},
        {"item":"Bruschetta al pomodoro","insumo":"Salsa de tomate","qty":0.05},
        {"item":"Focaccia con romero","insumo":"Harina 00","qty":0.12},
        {"item":"Burrata con albahaca","insumo":"Mozzarella","qty":0.15},
        {"item":"Pizza Margherita","insumo":"Harina 00","qty":0.25},
        {"item":"Pizza Margherita","insumo":"Salsa de tomate","qty":0.12},
        {"item":"Pizza Margherita","insumo":"Mozzarella","qty":0.18},
        {"item":"Pizza Quattro Formaggi","insumo":"Gorgonzola","qty":0.08},
        {"item":"Lasagna de la nonna","insumo":"Pasta fresca","qty":0.22},
        {"item":"Fettuccine al pesto","insumo":"Pasta fresca","qty":0.18},
        {"item":"Fettuccine al pesto","insumo":"Albahaca fresca","qty":0.02},
        {"item":"Tiramisú","insumo":"Queso mascarpone","qty":0.09},
        {"item":"Copa de vino tinto","insumo":"Vino tinto","qty":0.15}
      ]
    },
    {
      "slug": "prueba-tres",
      "restaurante": "Prueba Tres · Sushi Kawa",
      "sucursal": "Providencia",
      "precio": 6000,
      "prefijo": "T",
      "theme": {
        "accent": "lime", "brand_hex": "#1F3A5F", "corner": "recto",
        "animation": "ninguna", "emoji": "🍣", "title": "Sushi Kawa",
        "tagline": "Barra de sushi y ramen · Providencia",
        "header_badge": "Barra fría",
        "greeting": "Irasshaimase 🌊 elige de la barra",
        "footer": "Arigato · vuelve por otro roll 🍥",
        "bg_mode": "gradiente",
        "bg_gradient": "linear-gradient(135deg, #eaf2f8, #6f9ec7, #1f3a5f)",
        "bg_overlay": 55, "coupon_code_prefix": "KAW"
      },
      "carta": [
        {"cat":"Para partir","sort":1,"station":"cocina","items":[
          {"name":"Edamame con sal de mar","price":4400,"cost":1300},
          {"name":"Gyozas de cerdo","price":6200,"cost":2400},
          {"name":"Sopa miso","price":3800,"cost":900}
        ]},
        {"cat":"Rolls","sort":2,"station":"cocina","items":[
          {"name":"California roll (10 cortes)","price":8900,"cost":3400},
          {"name":"Sake roll de salmón","price":10500,"cost":4600},
          {"name":"Roll crispy panko","price":11200,"cost":4800},
          {"name":"Roll vegetariano","price":7900,"cost":2600}
        ]},
        {"cat":"Ramen y calientes","sort":3,"station":"cocina","items":[
          {"name":"Ramen tonkotsu","price":12900,"cost":5200},
          {"name":"Yakisoba de pollo","price":11500,"cost":4300}
        ]},
        {"cat":"Postres","sort":4,"station":"cocina","items":[
          {"name":"Mochi de matcha","price":4900,"cost":1600}
        ]},
        {"cat":"Bebidas","sort":5,"station":"barra","items":[
          {"name":"Té verde frío","price":3200,"cost":800},
          {"name":"Limonada de jengibre","price":3900,"cost":1100},
          {"name":"Cerveza japonesa","price":5900,"cost":2200}
        ]}
      ],
      "insumos": [
        {"name":"Salmón fresco","area":"Frío","unit":"kg","stock":14,"min":4,"par":18},
        {"name":"Arroz para sushi","area":"Seco","unit":"kg","stock":45,"min":12,"par":60},
        {"name":"Alga nori","area":"Seco","unit":"unidades","stock":300,"min":100,"par":400},
        {"name":"Palta","area":"Frío","unit":"kg","stock":16,"min":5,"par":20},
        {"name":"Queso crema","area":"Frío","unit":"kg","stock":10,"min":3,"par":14},
        {"name":"Panko","area":"Seco","unit":"kg","stock":8,"min":2,"par":10},
        {"name":"Fideos ramen","area":"Seco","unit":"kg","stock":12,"min":4,"par":16},
        {"name":"Caldo tonkotsu","area":"Frío","unit":"litros","stock":20,"min":6,"par":25},
        {"name":"Té verde","area":"Barra","unit":"kg","stock":3,"min":1,"par":4}
      ],
      "recetas": [
        {"item":"California roll (10 cortes)","insumo":"Arroz para sushi","qty":0.2},
        {"item":"California roll (10 cortes)","insumo":"Alga nori","qty":1},
        {"item":"California roll (10 cortes)","insumo":"Palta","qty":0.08},
        {"item":"Sake roll de salmón","insumo":"Salmón fresco","qty":0.12},
        {"item":"Sake roll de salmón","insumo":"Arroz para sushi","qty":0.2},
        {"item":"Sake roll de salmón","insumo":"Alga nori","qty":1},
        {"item":"Roll crispy panko","insumo":"Panko","qty":0.06},
        {"item":"Roll crispy panko","insumo":"Queso crema","qty":0.05},
        {"item":"Roll crispy panko","insumo":"Arroz para sushi","qty":0.2},
        {"item":"Roll vegetariano","insumo":"Palta","qty":0.1},
        {"item":"Roll vegetariano","insumo":"Arroz para sushi","qty":0.2},
        {"item":"Ramen tonkotsu","insumo":"Fideos ramen","qty":0.18},
        {"item":"Ramen tonkotsu","insumo":"Caldo tonkotsu","qty":0.4},
        {"item":"Té verde frío","insumo":"Té verde","qty":0.01}
      ]
    },
    {
      "slug": "prueba-cuatro",
      "restaurante": "Prueba Cuatro · Taquería El Fuego",
      "sucursal": "Bellavista",
      "precio": 3500,
      "prefijo": "C",
      "theme": {
        "accent": "coral", "brand_hex": "#E2611B", "corner": "redondo",
        "animation": "brillo", "emoji": "🌮", "title": "Taquería El Fuego",
        "tagline": "Tacos, birria y salsas de la casa · Bellavista",
        "header_badge": "Salsas picantes",
        "greeting": "¡Órale! Pide tus tacos 🌶️",
        "footer": "Gracias por venir · aquí siempre hay salsa 🔥",
        "bg_mode": "gradiente",
        "bg_gradient": "linear-gradient(135deg, #fff4d6, #f8a23b, #e2611b)",
        "bg_overlay": 62, "coupon_code_prefix": "FUE"
      },
      "carta": [
        {"cat":"Antojitos","sort":1,"station":"cocina","items":[
          {"name":"Guacamole con totopos","price":5600,"cost":1900},
          {"name":"Elote en vaso","price":4200,"cost":1200},
          {"name":"Quesadilla de queso","price":5900,"cost":2100}
        ]},
        {"cat":"Tacos","sort":2,"station":"cocina","items":[
          {"name":"Taco de birria (3u)","price":9900,"cost":4100},
          {"name":"Taco al pastor (3u)","price":8900,"cost":3400},
          {"name":"Taco de pollo asado (3u)","price":8200,"cost":3000},
          {"name":"Taco vegetariano (3u)","price":7600,"cost":2400}
        ]},
        {"cat":"Fuertes","sort":3,"station":"cocina","items":[
          {"name":"Burrito El Fuego","price":11900,"cost":4500},
          {"name":"Nachos de la casa","price":9500,"cost":3300}
        ]},
        {"cat":"Postres","sort":4,"station":"cocina","items":[
          {"name":"Churros con dulce de leche","price":4700,"cost":1400}
        ]},
        {"cat":"Bebidas","sort":5,"station":"barra","items":[
          {"name":"Agua de horchata","price":3600,"cost":1000},
          {"name":"Agua de jamaica","price":3400,"cost":900},
          {"name":"Michelada","price":6400,"cost":2300}
        ]}
      ],
      "insumos": [
        {"name":"Tortilla de maíz","area":"Seco","unit":"unidades","stock":600,"min":200,"par":800},
        {"name":"Carne de birria","area":"Frío","unit":"kg","stock":18,"min":5,"par":24},
        {"name":"Cerdo al pastor","area":"Frío","unit":"kg","stock":16,"min":5,"par":20},
        {"name":"Pollo","area":"Frío","unit":"kg","stock":20,"min":6,"par":25},
        {"name":"Palta para guacamole","area":"Frío","unit":"kg","stock":15,"min":5,"par":20},
        {"name":"Queso rallado","area":"Frío","unit":"kg","stock":12,"min":4,"par":16},
        {"name":"Totopos","area":"Seco","unit":"kg","stock":14,"min":4,"par":18},
        {"name":"Arroz para horchata","area":"Seco","unit":"kg","stock":10,"min":3,"par":12},
        {"name":"Flor de jamaica","area":"Seco","unit":"kg","stock":4,"min":1,"par":6}
      ],
      "recetas": [
        {"item":"Guacamole con totopos","insumo":"Palta para guacamole","qty":0.18},
        {"item":"Guacamole con totopos","insumo":"Totopos","qty":0.1},
        {"item":"Quesadilla de queso","insumo":"Tortilla de maíz","qty":2},
        {"item":"Quesadilla de queso","insumo":"Queso rallado","qty":0.09},
        {"item":"Taco de birria (3u)","insumo":"Tortilla de maíz","qty":3},
        {"item":"Taco de birria (3u)","insumo":"Carne de birria","qty":0.18},
        {"item":"Taco al pastor (3u)","insumo":"Tortilla de maíz","qty":3},
        {"item":"Taco al pastor (3u)","insumo":"Cerdo al pastor","qty":0.17},
        {"item":"Taco de pollo asado (3u)","insumo":"Tortilla de maíz","qty":3},
        {"item":"Taco de pollo asado (3u)","insumo":"Pollo","qty":0.18},
        {"item":"Burrito El Fuego","insumo":"Carne de birria","qty":0.15},
        {"item":"Nachos de la casa","insumo":"Totopos","qty":0.15},
        {"item":"Nachos de la casa","insumo":"Queso rallado","qty":0.1},
        {"item":"Agua de horchata","insumo":"Arroz para horchata","qty":0.05},
        {"item":"Agua de jamaica","insumo":"Flor de jamaica","qty":0.02}
      ]
    }
  ]
  $json$;

  v_local   jsonb;
  v_theme   jsonb;
  v_cat     jsonb;
  v_item    jsonb;
  v_insumo  jsonb;
  v_receta  jsonb;
  v_persona jsonb;
  v_rest_id uuid;
  v_suc_id  uuid;
  v_sec_id  uuid;
  v_cat_id  uuid;
  v_item_id uuid;
  v_inv_id  uuid;
  v_prefijo text;
  v_nombres text[];
  n         integer;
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
      update public.saas_sucursales
         set activa = true,
             nombre = v_local->>'sucursal',
             precio_dia = (v_local->>'precio')::int
       where id = v_suc_id;
    end if;

    -- 30 días pagados desde hoy, para que el local pueda operar sin bloqueos.
    insert into public.saas_dias (sucursal_id, fecha, origen, monto, nota)
    select v_suc_id, (current_date + d), 'prueba', 0, 'Datos de prueba (81)'
      from generate_series(0, 29) as d
    on conflict (sucursal_id, fecha) do nothing;

    -- ── Sectores y mesas propias ────────────────────────────────────────────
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

    -- ── Cara de la carta pública (logo, color, textos, fondo) ───────────────
    v_theme := v_local->'theme';

    insert into public.carta_theme (sucursal_id) values (v_suc_id)
    on conflict (sucursal_id) do nothing;

    update public.carta_theme
       set accent             = v_theme->>'accent',
           corner             = v_theme->>'corner',
           animation          = v_theme->>'animation',
           emoji              = v_theme->>'emoji',
           title              = v_theme->>'title',
           tagline            = v_theme->>'tagline',
           header_badge       = v_theme->>'header_badge',
           brand_hex          = v_theme->>'brand_hex',
           greeting           = v_theme->>'greeting',
           footer             = v_theme->>'footer',
           bg_mode            = v_theme->>'bg_mode',
           bg_gradient        = v_theme->>'bg_gradient',
           bg_overlay         = (v_theme->>'bg_overlay')::int,
           coupon_code_prefix = v_theme->>'coupon_code_prefix',
           updated_at         = now()
     where sucursal_id = v_suc_id;

    -- ── Carta propia con sus precios y costos ───────────────────────────────
    v_nombres := array[]::text[];

    for v_cat in select * from jsonb_array_elements(v_local->'carta') loop
      select c.id into v_cat_id
        from public.menu_categories c
       where c.sucursal_id = v_suc_id and c.name = v_cat->>'cat';

      if v_cat_id is null then
        insert into public.menu_categories (name, sort, sucursal_id)
        values (v_cat->>'cat', (v_cat->>'sort')::int, v_suc_id)
        returning id into v_cat_id;
      else
        update public.menu_categories
           set sort = (v_cat->>'sort')::int
         where id = v_cat_id;
      end if;

      for v_item in select * from jsonb_array_elements(v_cat->'items') loop
        v_nombres := v_nombres || (v_item->>'name');

        select i.id into v_item_id
          from public.menu_items i
         where i.sucursal_id = v_suc_id and i.name = v_item->>'name';

        if v_item_id is null then
          insert into public.menu_items
            (name, category_id, price, cost, station, available, sucursal_id)
          values (v_item->>'name', v_cat_id, (v_item->>'price')::int,
                  (v_item->>'cost')::numeric, v_cat->>'station', true, v_suc_id);
        else
          update public.menu_items
             set category_id = v_cat_id,
                 price       = (v_item->>'price')::int,
                 cost        = (v_item->>'cost')::numeric,
                 station     = v_cat->>'station',
                 available   = true
           where id = v_item_id;
        end if;
      end loop;
    end loop;

    -- Lo que quedó fuera de la carta nueva se esconde (no se borra: puede
    -- tener ventas antiguas asociadas).
    update public.menu_items
       set available = false
     where sucursal_id = v_suc_id
       and not (name = any (v_nombres));

    -- Categorías vacías del set anterior: al final de la lista.
    update public.menu_categories c
       set sort = 90
     where c.sucursal_id = v_suc_id
       and not exists (
         select 1 from public.menu_items i
          where i.category_id = c.id and i.available
       );

    -- ── Bodega propia de cada cocina ────────────────────────────────────────
    for v_insumo in select * from jsonb_array_elements(v_local->'insumos') loop
      if not exists (
        select 1 from public.inventory_items x
         where x.sucursal_id = v_suc_id and x.name = v_insumo->>'name'
      ) then
        insert into public.inventory_items
          (name, area, unit, stock, min_qty, par_qty, sucursal_id)
        values (v_insumo->>'name', v_insumo->>'area', v_insumo->>'unit',
                (v_insumo->>'stock')::numeric, (v_insumo->>'min')::numeric,
                (v_insumo->>'par')::numeric, v_suc_id);
      else
        update public.inventory_items
           set area    = v_insumo->>'area',
               unit    = v_insumo->>'unit',
               min_qty = (v_insumo->>'min')::numeric,
               par_qty = (v_insumo->>'par')::numeric
         where sucursal_id = v_suc_id and name = v_insumo->>'name';
      end if;
    end loop;

    -- ── Receta de cada plato (descuenta stock al vender) ────────────────────
    for v_receta in select * from jsonb_array_elements(v_local->'recetas') loop
      select i.id into v_item_id
        from public.menu_items i
       where i.sucursal_id = v_suc_id and i.name = v_receta->>'item';

      select x.id into v_inv_id
        from public.inventory_items x
       where x.sucursal_id = v_suc_id and x.name = v_receta->>'insumo';

      if v_item_id is not null and v_inv_id is not null then
        insert into public.menu_item_recipes (item_id, inventory_item_id, qty)
        values (v_item_id, v_inv_id, (v_receta->>'qty')::numeric)
        on conflict (item_id, inventory_item_id)
        do update set qty = excluded.qty;
      end if;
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
  end loop;
end;
$$;

-- ============================================================================
-- Cómo comprobar la separación entre locales después de correrlo:
--   1. Abre las cuatro cartas seguidas: /carta/prueba-uno, /carta/prueba-dos,
--      /carta/prueba-tres y /carta/prueba-cuatro. Tienen que verse distintas:
--      otro color, otro título, otros platos y otros precios.
--   2. En /carta se listan los cuatro locales con su color y estado.
--   3. Entra al panel de uno (PIN 123456) y revisa /menu, /inventario y las
--      mesas: sólo deben aparecer los de ese local (mesas U*, D*, T*, C*).
--   4. Ningún plato de un local debe aparecer en la carta de otro.
--
-- Para borrar estos datos de prueba (borra también sus ventas):
--   delete from public.saas_restaurantes
--    where nombre like 'Prueba %';
-- ============================================================================