-- 20260912090000 · Tema Tech Skeuo para carta y app
-- Permite que el equipo dueño elija el estilo tecnológico en todos los restaurantes.

alter table public.saas_estilo
  drop constraint if exists saas_estilo_app_skin_check;

alter table public.saas_estilo
  add constraint saas_estilo_app_skin_check
  check (app_skin in ('neobrutal', 'glass', 'spatial', 'skeuo-tech'));

alter table public.carta_theme
  drop constraint if exists carta_theme_app_skin_check;

alter table public.carta_theme
  add constraint carta_theme_app_skin_check
  check (app_skin in ('neobrutal', 'glass', 'spatial', 'skeuo-tech'));
