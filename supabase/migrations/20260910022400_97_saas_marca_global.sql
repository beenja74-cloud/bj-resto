/*
# 97 · Marca global del servicio (colores y tipografías)

El equipo dueño del software elige los colores y las dos tipografías que usa
TODO el sistema: las pantallas del POS, la portada de la carta (`/carta`) y
las cartas públicas de cada restaurante. Se guarda junto al estilo visual, en
la fila única de `saas_estilo`.

Lectura: pública (la carta la abre cualquiera y debe verse con la marca buena).
Escritura: sólo el equipo dueño (`saas_es_admin()`), igual que el resto de la
fila: las políticas ya existentes de la tabla cubren estas columnas.

Requiere: 95.
*/

alter table public.saas_estilo
  add column if not exists marca_acento text,
  add column if not exists marca_accion text,
  add column if not exists marca_alerta text,
  add column if not exists marca_fondo text,
  add column if not exists marca_tinta text,
  add column if not exists fuente_titulos text,
  add column if not exists fuente_texto text;

-- Sólo colores en formato #rrggbb (o vacío = valor por defecto de la app).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'saas_estilo_colores_hex'
      and conrelid = 'public.saas_estilo'::regclass
  ) then
    alter table public.saas_estilo
      add constraint saas_estilo_colores_hex check (
        (marca_acento is null or marca_acento ~ '^#[0-9a-fA-F]{6}$')
        and (marca_accion is null or marca_accion ~ '^#[0-9a-fA-F]{6}$')
        and (marca_alerta is null or marca_alerta ~ '^#[0-9a-fA-F]{6}$')
        and (marca_fondo  is null or marca_fondo  ~ '^#[0-9a-fA-F]{6}$')
        and (marca_tinta  is null or marca_tinta  ~ '^#[0-9a-fA-F]{6}$')
      );
  end if;
end $$;

-- Tipografías permitidas (mismas que ofrece el panel).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'saas_estilo_fuentes'
      and conrelid = 'public.saas_estilo'::regclass
  ) then
    alter table public.saas_estilo
      add constraint saas_estilo_fuentes check (
        (fuente_titulos is null or fuente_titulos in (
          'space-grotesk','outfit','inter','dm-sans','manrope','poppins',
          'montserrat','nunito','playfair','lora','bebas','oswald'))
        and (fuente_texto is null or fuente_texto in (
          'space-grotesk','outfit','inter','dm-sans','manrope','poppins',
          'montserrat','nunito','playfair','lora','bebas','oswald'))
      );
  end if;
end $$;

-- Asegura la fila única (por si esta instalación nunca guardó estilo).
insert into public.saas_estilo (id) values (true)
on conflict (id) do nothing;
