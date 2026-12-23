-- BDM Lounge ships its verified brand mark as WebP; the historical PNG path is a 404.
update public.saas_sucursales
set logo_url = '/assets/bdm-lounge/bdm-lounge-logo.webp'
where slug = 'bdm-lounge'
  and logo_url = '/assets/bdm-lounge/bdm-lounge-logo.png';

update public.carta_theme
set logo_url = '/assets/bdm-lounge/bdm-lounge-logo.webp'
where sucursal_id in (
  select id
  from public.saas_sucursales
  where slug = 'bdm-lounge'
  limit 1
)
  and logo_url = '/assets/bdm-lounge/bdm-lounge-logo.png';
