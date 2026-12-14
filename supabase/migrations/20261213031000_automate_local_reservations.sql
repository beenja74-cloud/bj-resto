-- Automatización de reservas: historial auditable y eventos idempotentes en el outbox existente.
begin;
alter table public.local_reservas drop constraint if exists local_reservas_estado_check;
alter table public.local_reservas add constraint local_reservas_estado_check check (estado in ('pendiente','confirmada','rechazada','cancelada'));
create table if not exists public.local_reserva_historial (id uuid primary key default gen_random_uuid(), reserva_id uuid not null references public.local_reservas(id) on delete cascade, sucursal_id uuid not null references public.saas_sucursales(id) on delete cascade, estado text not null check (estado in ('pendiente','confirmada','rechazada','cancelada')), actor_user_id uuid references auth.users(id) on delete set null, created_at timestamptz not null default now());
create index if not exists local_reserva_historial_reserva_idx on public.local_reserva_historial(reserva_id, created_at desc);
create index if not exists local_reserva_historial_branch_idx on public.local_reserva_historial(sucursal_id, created_at desc);
revoke all on public.local_reserva_historial from public, anon, authenticated;
grant all on public.local_reserva_historial to service_role;
alter table public.local_reserva_historial enable row level security;
alter table public.local_reserva_historial force row level security;
drop policy if exists local_reserva_historial_service on public.local_reserva_historial;
create policy local_reserva_historial_service on public.local_reserva_historial for all to service_role using (true) with check (true);
create or replace function public.local_reserva_solicitar(p_slug text,p_request_id uuid,p_datos jsonb) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare v uuid; rid uuid; inserted boolean := false;
begin
  if p_request_id is null or p_datos is null or jsonb_typeof(p_datos)<>'object' or length(p_datos::text)>10000 or not (p_datos ?& array['nombre','telefono','email','fecha','personas','notas','consentimiento']) or p_datos->'consentimiento' is distinct from 'true'::jsonb then raise exception 'RESERVA_INVALIDA'; end if;
  select id into v from public.saas_sucursales where slug=p_slug and activa and portada_visible and not coalesce(archivada,false);
  if v is null then raise exception 'LOCAL_NO_DISPONIBLE'; end if;
  select id into rid from public.local_reservas where sucursal_id=v and request_id=p_request_id;
  if rid is not null then return jsonb_build_object('id',rid,'estado',(select estado from public.local_reservas where id=rid)); end if;
  if (p_datos->>'fecha')::timestamptz<=now() then raise exception 'FECHA_PASADA'; end if;
  insert into public.local_reservas(sucursal_id,request_id,nombre,telefono,email,fecha,personas,notas,consentimiento) values(v,p_request_id,trim(p_datos->>'nombre'),trim(p_datos->>'telefono'),trim(p_datos->>'email'),(p_datos->>'fecha')::timestamptz,(p_datos->>'personas')::integer,p_datos->>'notas',true) on conflict(sucursal_id,request_id) do nothing returning id into rid;
  inserted := rid is not null;
  if not inserted then select id into rid from public.local_reservas where sucursal_id=v and request_id=p_request_id;
  else
    insert into public.local_reserva_historial(reserva_id,sucursal_id,estado) values(rid,v,'pendiente');
    perform public.pos_outbox_enqueue(v,'reserva.solicitud_recibida','local_reserva',rid,'reserva:'||rid::text||':solicitud_recibida',jsonb_build_object('reservation_id',rid,'status','pendiente'));
  end if;
  return jsonb_build_object('id',rid,'estado',(select estado from public.local_reservas where id=rid));
end; $$;
revoke all on function public.local_reserva_solicitar(text,uuid,jsonb) from public;
grant execute on function public.local_reserva_solicitar(text,uuid,jsonb) to anon,authenticated,service_role;
create or replace function public.local_reserva_estado(p_slug text,p_id uuid,p_estado text) returns void language plpgsql security definer set search_path=public, extensions as $$
declare v uuid := public.local_agenda_admin_branch(p_slug); old_estado text;
begin
  if p_estado is null or p_estado not in ('confirmada','rechazada','cancelada') then raise exception 'ESTADO_INVALIDO'; end if;
  select estado into old_estado from public.local_reservas where id=p_id and sucursal_id=v for update;
  if old_estado is null then raise exception 'SOLICITUD_NO_DISPONIBLE'; end if;
  if not ((old_estado='pendiente' and p_estado in ('confirmada','rechazada')) or (old_estado='confirmada' and p_estado='cancelada')) then raise exception 'TRANSICION_INVALIDA'; end if;
  update public.local_reservas set estado=p_estado where id=p_id and sucursal_id=v;
  insert into public.local_reserva_historial(reserva_id,sucursal_id,estado,actor_user_id) values(p_id,v,p_estado,auth.uid());
  perform public.pos_outbox_enqueue(v,'reserva.estado_actualizado','local_reserva',p_id,'reserva:'||p_id::text||':estado:'||p_estado,jsonb_build_object('reservation_id',p_id,'status',p_estado,'previous_status',old_estado));
end; $$;
revoke all on function public.local_reserva_estado(text,uuid,text) from public,anon;
grant execute on function public.local_reserva_estado(text,uuid,text) to authenticated,service_role;
commit;
