-- ============================================================================
-- 79 · Los dos restaurantes de prueba, cada uno con su propia cara
--
-- Qué cambia respecto de 78 (que dejaba a los dos locales iguales):
--   · Logo propio, color propio, emoji, título, bajada, saludo y pie distintos
--     en la carta pública de cada local (`carta_theme` por sucursal)
--   · Fondo con degradado propio: tierras cálidas en Sabor Andino, tomate y
--     albahaca en Pizzería Nonna
--   · Carta distinta y con precios distintos: cocina chilena en Sabor Andino,
--     pizzas y pastas en Pizzería Nonna (con su costo, para ver márgenes)
--   · Insumos propios de cada cocina (bodega) y receta de cada plato, para que
--     el descuento de stock funcione al vender
--
-- Requiere: haber corrido 01 a 78.
-- Idempotente: se puede volver a ejecutar; no duplica nada.
-- Los platos viejos que ya no están en la carta nueva no se borran (podrían
-- tener ventas): quedan marcados como no disponibles.
--
-- ⚠️ Es una base de PRUEBAS. No lo corras en la base de un cliente real.
-- ============================================================================

do $$
declare
  v_locales jsonb := $json$
  [
    {
      "slug": "prueba-uno",
      "theme": {
        "accent": "butter",
        "brand_hex": "#B4552D",
        "corner": "suave",
        "animation": "flotar",
        "emoji": "⛰️",
        "title": "Sabor Andino",
        "tagline": "Cocina chilena de olla · Casa matriz",
        "header_badge": "Cocina casera",
        "logo_url": "/__l5e/assets-v1/41613e90-f199-4743-a6cc-08cf62d90c2b/logo-sabor-andino.png",
        "greeting": "¡Bienvenidos a la mesa andina! 🤎",
        "footer": "Gracias por compartir nuestra olla. ¡Vuelve pronto! 🫕",
        "bg_mode": "gradiente",
        "bg_gradient": "linear-gradient(135deg, #fff1b8, #ffb37a, #b4552d)",
        "bg_overlay": 60,
        "coupon_code_prefix": "AND"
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
          {"name":"Reineta a la plancha","price":12900,"cost":5200},
          {"name":"Pastel de choclo","price":9900,"cost":3500}
        ]},
        {"cat":"Postres","sort":3,"station":"cocina","items":[
          {"name":"Leche asada","price":4600,"cost":1300},
          {"name":"Mote con huesillos","price":4300,"cost":1100}
        ]},
        {"cat":"Bebidas","sort":4,"station":"barra","items":[
          {"name":"Bebida en lata","price":2500,"cost":900},
          {"name":"Jugo natural","price":3600,"cost":1200},
          {"name":"Agua mineral","price":2000,"cost":700},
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
        {"name":"Huevos","area":"Frío","unit":"unidades","stock":180,"min":60,"par":240},
        {"name":"Leche","area":"Frío","unit":"litros","stock":24,"min":6,"par":30},
        {"name":"Huesillos","area":"Seco","unit":"kg","stock":8,"min":2,"par":10},
        {"name":"Café en grano","area":"Seco","unit":"kg","stock":5,"min":1,"par":6},
        {"name":"Bebida lata 350cc","area":"Barra","unit":"unidades","stock":120,"min":36,"par":144}
      ],
      "recetas": [
        {"item":"Empanada de pino","insumo":"Carne de vacuno","qty":0.08},
        {"item":"Empanada de pino","insumo":"Harina","qty":0.12},
        {"item":"Sopaipillas con pebre","insumo":"Harina","qty":0.15},
        {"item":"Ceviche de reineta","insumo":"Reineta","qty":0.18},
        {"item":"Lomo a lo pobre","insumo":"Carne de vacuno","qty":0.25},
        {"item":"Lomo a lo pobre","insumo":"Papas","qty":0.3},
        {"item":"Lomo a lo pobre","insumo":"Huevos","qty":2},
        {"item":"Cazuela de vacuno","insumo":"Carne de vacuno","qty":0.2},
        {"item":"Cazuela de vacuno","insumo":"Papas","qty":0.25},
        {"item":"Reineta a la plancha","insumo":"Reineta","qty":0.22},
        {"item":"Pastel de choclo","insumo":"Choclo molido","qty":0.35},
        {"item":"Pastel de choclo","insumo":"Carne de vacuno","qty":0.1},
        {"item":"Leche asada","insumo":"Leche","qty":0.25},
        {"item":"Leche asada","insumo":"Huevos","qty":2},
        {"item":"Mote con huesillos","insumo":"Huesillos","qty":0.08},
        {"item":"Café de grano","insumo":"Café en grano","qty":0.015},
        {"item":"Bebida en lata","insumo":"Bebida lata 350cc","qty":1}
      ]
    },
    {
      "slug": "prueba-dos",
      "theme": {
        "accent": "coral",
        "brand_hex": "#9C1B2E",
        "corner": "redondo",
        "animation": "rebote",
        "emoji": "🍕",
        "title": "Pizzería Nonna",
        "tagline": "Masa madre y horno de piedra · Centro",
        "header_badge": "Horno de piedra",
        "logo_url": "/__l5e/assets-v1/b239f727-0ff0-4ec1-8ad0-83a45732f169/logo-pizzeria-nonna.png",
        "greeting": "Benvenuti! La nonna ya prendió el horno 🔥",
        "footer": "Grazie mille · te esperamos con otra porción 🍅",
        "bg_mode": "gradiente",
        "bg_gradient": "linear-gradient(135deg, #f7f3e8, #8fc98a, #9c1b2e)",
        "bg_overlay": 65,
        "coupon_code_prefix": "NON"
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
          {"name":"Pizza Quattro Formaggi","price":14900,"cost":6300},
          {"name":"Pizza Prosciutto e Funghi","price":15500,"cost":6800}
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
          {"name":"Agua con gas","price":2200,"cost":800},
          {"name":"Espresso","price":2600,"cost":700},
          {"name":"Copa de vino tinto","price":6500,"cost":2400}
        ]}
      ],
      "insumos": [
        {"name":"Harina 00","area":"Seco","unit":"kg","stock":60,"min":15,"par":80},
        {"name":"Salsa de tomate","area":"Seco","unit":"litros","stock":30,"min":8,"par":40},
        {"name":"Mozzarella","area":"Frío","unit":"kg","stock":22,"min":6,"par":30},
        {"name":"Gorgonzola","area":"Frío","unit":"kg","stock":6,"min":2,"par":8},
        {"name":"Jamón de pierna","area":"Frío","unit":"kg","stock":9,"min":3,"par":12},
        {"name":"Champiñones","area":"Frío","unit":"kg","stock":10,"min":3,"par":12},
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
        {"item":"Burrata con albahaca","insumo":"Albahaca fresca","qty":0.01},
        {"item":"Pizza Margherita","insumo":"Harina 00","qty":0.25},
        {"item":"Pizza Margherita","insumo":"Salsa de tomate","qty":0.12},
        {"item":"Pizza Margherita","insumo":"Mozzarella","qty":0.18},
        {"item":"Pizza Napolitana","insumo":"Harina 00","qty":0.25},
        {"item":"Pizza Napolitana","insumo":"Mozzarella","qty":0.2},
        {"item":"Pizza Napolitana","insumo":"Jamón de pierna","qty":0.08},
        {"item":"Pizza Quattro Formaggi","insumo":"Harina 00","qty":0.25},
        {"item":"Pizza Quattro Formaggi","insumo":"Mozzarella","qty":0.15},
        {"item":"Pizza Quattro Formaggi","insumo":"Gorgonzola","qty":0.08},
        {"item":"Pizza Prosciutto e Funghi","insumo":"Harina 00","qty":0.25},
        {"item":"Pizza Prosciutto e Funghi","insumo":"Mozzarella","qty":0.18},
        {"item":"Pizza Prosciutto e Funghi","insumo":"Jamón de pierna","qty":0.09},
        {"item":"Pizza Prosciutto e Funghi","insumo":"Champiñones","qty":0.07},
        {"item":"Lasagna de la nonna","insumo":"Pasta fresca","qty":0.22},
        {"item":"Lasagna de la nonna","insumo":"Salsa de tomate","qty":0.15},
        {"item":"Lasagna de la nonna","insumo":"Mozzarella","qty":0.1},
        {"item":"Fettuccine al pesto","insumo":"Pasta fresca","qty":0.2},
        {"item":"Fettuccine al pesto","insumo":"Albahaca fresca","qty":0.02},
        {"item":"Tiramisú","insumo":"Queso mascarpone","qty":0.09},
        {"item":"Panna cotta","insumo":"Queso mascarpone","qty":0.06},
        {"item":"Copa de vino tinto","insumo":"Vino tinto","qty":0.15}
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
  v_suc_id  uuid;
  v_cat_id  uuid;
  v_item_id uuid;
  v_inv_id  uuid;
  v_nombres text[];
begin
  for v_local in select * from jsonb_array_elements(v_locales) loop
    select s.id into v_suc_id
      from public.saas_sucursales s
     where s.slug = v_local->>'slug';

    if v_suc_id is null then
      raise notice 'Falta la sucursal %, corre antes 78_datos-de-prueba.sql', v_local->>'slug';
      continue;
    end if;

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
           logo_url           = v_theme->>'logo_url',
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

    -- Categorías vacías del set anterior: se mandan al final de la lista.
    update public.menu_categories c
       set sort = 90
     where c.sucursal_id = v_suc_id
       and not exists (
         select 1 from public.menu_items i
          where i.category_id = c.id and i.available
       );

    -- ── Insumos propios de cada cocina ──────────────────────────────────────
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
  end loop;
end;
$$;

-- ============================================================================
-- Cómo verlo después de correrlo:
--   /carta/prueba-uno  → Sabor Andino: logo de montaña, tonos tierra, carta
--                        chilena con sus precios
--   /carta/prueba-dos  → Pizzería Nonna: logo de pizza, rojo tomate y verde
--                        albahaca, pizzas y pastas con otros precios
--   /inventario de cada local → bodega distinta, con su propio stock
-- ============================================================================
