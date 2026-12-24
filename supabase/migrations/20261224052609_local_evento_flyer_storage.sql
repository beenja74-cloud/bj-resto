begin;

-- Los flyers visibles en una Landing son medios públicos, pero sólo un
-- administrador autorizado de la sucursal puede cargarlos, reemplazarlos o borrarlos.
-- Nunca convertir ni reconfigurar silenciosamente un bucket preexistente.
do $$
declare
  v_bucket storage.buckets%rowtype;
begin
  select * into v_bucket
  from storage.buckets
  where id = 'landing-flyers'
  for update;

  if found then
    if v_bucket.name is distinct from 'landing-flyers'
       or v_bucket.public is distinct from true
       or v_bucket.file_size_limit is distinct from 5242880
       or v_bucket.allowed_mime_types is distinct from array['image/jpeg', 'image/png', 'image/webp']::text[] then
      raise exception 'BUCKET_LANDING_FLYERS_CONFIGURACION_INESPERADA';
    end if;
  else
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'landing-flyers',
      'landing-flyers',
      true,
      5242880,
      array['image/jpeg', 'image/png', 'image/webp']
    );
  end if;
end;
$$;

alter table public.local_eventos
  add column if not exists flyer_imagen text not null default '';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'local_eventos_flyer_imagen_path_check'
      and conrelid = 'public.local_eventos'::regclass
  ) then
    alter table public.local_eventos
      add constraint local_eventos_flyer_imagen_path_check
      check (
        length(flyer_imagen) <= 128
        and (
          flyer_imagen = ''
          or flyer_imagen ~ '^[a-z0-9]+(-[a-z0-9]+)*/[0-9a-fA-F-]{36}\.(jpg|png|webp)$'
        )
      );
  end if;
end;
$$;

-- Usa el mismo control de sesión, rol y tenant que la agenda operativa.
-- La clave del objeto comienza con el slug para validar la sucursal sin aceptar
-- IDs de tenant enviados desde el navegador.
create function public.local_flyer_storage_puede_ruta(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, storage
as $$
declare
  v_slug text;
begin
  if auth.uid() is null
     or p_name is null
     or p_name !~ '^[a-z0-9]+(-[a-z0-9]+)*/[0-9a-fA-F-]{36}\.(jpg|png|webp)$' then
    return false;
  end if;

  v_slug := (storage.foldername(p_name))[1];
  if v_slug is null then
    return false;
  end if;

  begin
    perform public.local_agenda_admin_branch(v_slug);
    return true;
  exception when others then
    return false;
  end;
end;
$$;
revoke all on function public.local_flyer_storage_puede_ruta(text) from public, anon, service_role;
grant execute on function public.local_flyer_storage_puede_ruta(text) to authenticated;

drop policy if exists landing_flyers_select_authorized on storage.objects;
create policy landing_flyers_select_authorized on storage.objects
for select to authenticated
using (
  bucket_id = 'landing-flyers'
  and public.local_flyer_storage_puede_ruta(name)
);

drop policy if exists landing_flyers_insert_authorized on storage.objects;
create policy landing_flyers_insert_authorized on storage.objects
for insert to authenticated
with check (
  bucket_id = 'landing-flyers'
  and public.local_flyer_storage_puede_ruta(name)
);

drop policy if exists landing_flyers_update_authorized on storage.objects;
create policy landing_flyers_update_authorized on storage.objects
for update to authenticated
using (
  bucket_id = 'landing-flyers'
  and public.local_flyer_storage_puede_ruta(name)
)
with check (
  bucket_id = 'landing-flyers'
  and public.local_flyer_storage_puede_ruta(name)
);

drop policy if exists landing_flyers_delete_authorized on storage.objects;
create policy landing_flyers_delete_authorized on storage.objects
for delete to authenticated
using (
  bucket_id = 'landing-flyers'
  and public.local_flyer_storage_puede_ruta(name)
);

-- Nueva firma nominal para no reemplazar en producción la RPC que ya usan
-- versiones anteriores del panel operativo.
create function public.local_evento_guardar_flyer(p_slug text, p_evento jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_sucursal uuid := public.local_agenda_admin_branch(p_slug);
  v_id uuid;
  v_imagen text;
begin
  if p_evento is null
     or jsonb_typeof(p_evento) <> 'object'
     or length(p_evento::text) > 10000
     or not (p_evento ?& array['titulo','tipo','descripcion','inicio','fin','flyer','flyer_imagen','publicado'])
     or jsonb_typeof(p_evento->'publicado') <> 'boolean' then
    raise exception 'EVENTO_INVALIDO';
  end if;

  v_imagen := coalesce(p_evento->>'flyer_imagen', '');
  if v_imagen <> '' and (
    v_imagen !~ '^[a-z0-9]+(-[a-z0-9]+)*/[0-9a-fA-F-]{36}\.(jpg|png|webp)$'
    or split_part(v_imagen, '/', 1) <> p_slug
    or not exists (
      select 1
      from storage.objects o
      where o.bucket_id = 'landing-flyers'
        and o.name = v_imagen
    )
  ) then
    raise exception 'FLYER_INVALIDO' using errcode = '22023';
  end if;

  v_id := nullif(p_evento->>'id', '')::uuid;
  if v_id is null then
    insert into public.local_eventos (
      sucursal_id, titulo, tipo, descripcion, inicio, fin, flyer, flyer_imagen, publicado
    ) values (
      v_sucursal,
      trim(p_evento->>'titulo'),
      p_evento->>'tipo',
      p_evento->>'descripcion',
      (p_evento->>'inicio')::timestamptz,
      (p_evento->>'fin')::timestamptz,
      p_evento->>'flyer',
      v_imagen,
      (p_evento->>'publicado')::boolean
    ) returning id into v_id;
  else
    update public.local_eventos
    set titulo = trim(p_evento->>'titulo'),
        tipo = p_evento->>'tipo',
        descripcion = p_evento->>'descripcion',
        inicio = (p_evento->>'inicio')::timestamptz,
        fin = (p_evento->>'fin')::timestamptz,
        flyer = p_evento->>'flyer',
        flyer_imagen = v_imagen,
        publicado = (p_evento->>'publicado')::boolean,
        updated_at = now()
    where id = v_id
      and sucursal_id = v_sucursal;
    if not found then
      raise exception 'SIN_PERMISO' using errcode = '42501';
    end if;
  end if;

  return v_id;
end;
$$;
revoke all on function public.local_evento_guardar_flyer(text, jsonb) from public, anon, service_role;
grant execute on function public.local_evento_guardar_flyer(text, jsonb) to authenticated;

commit;
