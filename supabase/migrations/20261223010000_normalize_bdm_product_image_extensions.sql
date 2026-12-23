-- The BDM product exports are stored locally as WebP. Normalize any older
-- JPG/JPEG/PNG database references so the public carta never requests 404s.
update public.menu_items
set image_url = regexp_replace(image_url, '\.(?:jpe?g|png)$', '.webp', 'i')
where image_url ~* '^/assets/bdm-lounge/product-[a-f0-9]{32}\.(?:jpe?g|png)$';
