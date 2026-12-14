-- Corrige el login PIN multi-sucursal.
-- El mismo PIN puede existir en varias sucursales: el enlace de ingreso debe
-- fijar el local para no abrir un turno en el restaurante equivocado.
drop function if exists public.staff_login(text);
drop function if exists public.staff_login(text, text);

create or replace function public.staff_login(
  p_pin text,
  p_sucursal_slug text default null
)
returns table (
  token text,
  expires_at timestamptz,
  id uuid,
  name text,
  role public.app_role,
  views text[],
  sucursal_slug text,
  sucursal_nombre text
)
language plpgsql volatile security definer set search_path = public, extensions
as $$
declare
  v_ip text := public.pos_request_ip();
  v_device text := public.pos_request_device();
  v_fingerprint text := public.pos_hash_token(coalesce(p_pin, ''));
  v_fails int;
  v_ip_fails int;
  v_staff public.staff;
  v_branch public.saas_sucursales;
  v_token text;
  v_expires timestamptz := now() + interval '12 hours';
  v_slug text := nullif(trim(p_sucursal_slug), '');
begin
  select count(*) into v_fails
  from public.staff_login_attempts a
  where not a.success
    and a.created_at > now() - interval '15 minutes'
    and (case when v_device is not null then a.device_id = v_device
         else coalesce(a.ip, '') = coalesce(v_ip, '')
           and a.pin_fingerprint = v_fingerprint end);
  if v_fails >= 5 then
    raise exception 'BLOQUEADO' using errcode = '28000';
  end if;

  select count(*) into v_ip_fails
  from public.staff_login_attempts a
  where not a.success
    and a.created_at > now() - interval '15 minutes'
    and coalesce(a.ip, '') = coalesce(v_ip, '');
  if v_ip_fails >= 50 then
    raise exception 'BLOQUEADO' using errcode = '28000';
  end if;

  if p_pin !~ '^[0-9]{6,8}$' then
    insert into public.staff_login_attempts (staff_id, success, ip, device_id, pin_fingerprint)
    values (null, false, v_ip, v_device, v_fingerprint);
    raise exception 'PIN_INVALIDO' using errcode = '28000';
  end if;

  select s.* into v_staff
  from public.staff s
  join public.saas_sucursales br on br.id = s.sucursal_id
  where s.active
    and s.pin_hash is not null
    and s.pin_hash = extensions.crypt(p_pin, s.pin_hash)
    and (v_slug is null or br.slug = v_slug)
    and br.activa
    and not br.archivada
  order by s.created_at, s.id
  limit 1;

  if not found then
    insert into public.staff_login_attempts (staff_id, success, ip, device_id, pin_fingerprint)
    values (null, false, v_ip, v_device, v_fingerprint);
    raise exception 'PIN_INVALIDO' using errcode = '28000';
  end if;

  select br.* into v_branch
  from public.saas_sucursales br
  where br.id = v_staff.sucursal_id;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.staff_sessions (staff_id, token_hash, expires_at, created_ip)
  values (v_staff.id, public.pos_hash_token(v_token), v_expires, v_ip);
  insert into public.staff_login_attempts (staff_id, success, ip, device_id, pin_fingerprint)
  values (v_staff.id, true, v_ip, v_device, v_fingerprint);
  delete from public.staff_login_attempts a
  where not a.success
    and a.created_at > now() - interval '15 minutes'
    and v_device is not null
    and a.device_id = v_device;

  token := v_token;
  expires_at := v_expires;
  id := v_staff.id;
  name := v_staff.name;
  role := v_staff.role;
  views := v_staff.views;
  sucursal_slug := v_branch.slug;
  sucursal_nombre := v_branch.nombre;
  return next;
end;
$$;

revoke all on function public.staff_login(text, text) from public;
grant execute on function public.staff_login(text, text) to anon, authenticated;
