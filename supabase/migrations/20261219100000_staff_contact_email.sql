begin;

-- El correo de contacto del personal es opcional y pertenece a la sucursal.
-- PIN y RUT siguen protegidos: nunca se almacenan ni se devuelven en claro.
alter table public.staff
  add column if not exists email text;

alter table public.staff
  drop constraint if exists staff_email_length_check;
alter table public.staff
  add constraint staff_email_length_check
  check (email is null or length(email) between 3 and 240);

-- La lista administrativa devuelve el correo de contacto, pero sólo después
-- de validar la sucursal y el rol de plataforma/administración existente.
drop function if exists public.saas_staff_listar(uuid);
create function public.saas_staff_listar(p_sucursal uuid)
returns table (
  id uuid,
  name text,
  role public.app_role,
  views text[],
  active boolean,
  tiene_pin boolean,
  rut_configurado boolean,
  email text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.saas_exige_sucursal(p_sucursal);
  return query
    select s.id, s.name, s.role, coalesce(s.views, '{}'::text[]), s.active,
           (s.pin_hash is not null), (r.staff_id is not null), s.email, s.created_at
      from public.staff s
      left join public.staff_rut_private r on r.staff_id = s.id
     where s.sucursal_id = p_sucursal
     order by s.role::text, s.name;
end;
$$;
revoke all on function public.saas_staff_listar(uuid) from public, anon;
grant execute on function public.saas_staff_listar(uuid) to authenticated, service_role;

-- Actualiza sólo el correo de contacto; no permite cambiarlo desde una
-- sucursal distinta y conserva el mismo control de acceso de las demás RPC.
create or replace function public.saas_staff_correo_guardar(p_staff uuid, p_correo text)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_sucursal uuid;
  v_correo text := nullif(lower(trim(coalesce(p_correo, ''))), '');
begin
  select s.sucursal_id into v_sucursal from public.staff s where s.id = p_staff;
  if v_sucursal is null then raise exception 'No encontramos a esa persona'; end if;
  perform public.saas_exige_sucursal(v_sucursal);
  if v_correo is not null and (length(v_correo) > 240 or v_correo !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    raise exception 'Escribe un correo válido';
  end if;
  update public.staff set email = v_correo where id = p_staff and sucursal_id = v_sucursal;
end;
$$;
revoke all on function public.saas_staff_correo_guardar(uuid, text) from public, anon;
grant execute on function public.saas_staff_correo_guardar(uuid, text) to authenticated, service_role;

commit;
