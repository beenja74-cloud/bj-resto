-- Escalabilidad horizontal: outbox transaccional, idempotencia de comandos y locks por sucursal.
-- No guarda secretos ni payloads sensibles; el consumidor debe limitar y sanitizar el payload.

create table if not exists public.pos_command_outbox (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null default gen_random_uuid(),
  sucursal_id uuid not null references public.saas_sucursales(id),
  event_type text not null check (length(event_type) between 3 and 80),
  aggregate_type text not null check (length(aggregate_type) between 2 and 60),
  aggregate_id uuid,
  idempotency_key text,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pendiente' check (status in ('pendiente','procesando','completado','fallido','muerto')),
  attempts integer not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  processed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(event_id)
);

create unique index if not exists pos_command_outbox_idempotency_idx
  on public.pos_command_outbox(sucursal_id, event_type, idempotency_key)
  where idempotency_key is not null;
create index if not exists pos_command_outbox_claim_idx
  on public.pos_command_outbox(status, available_at, created_at);
create index if not exists pos_command_outbox_branch_idx
  on public.pos_command_outbox(sucursal_id, created_at desc);

alter table public.pos_command_outbox enable row level security;
alter table public.pos_command_outbox force row level security;

drop policy if exists pos_command_outbox_admin_read on public.pos_command_outbox;
create policy pos_command_outbox_admin_read on public.pos_command_outbox
  for select to authenticated
  using (public.saas_soy_admin() and sucursal_id = public.pos_sucursal_actual());

create or replace function public.pos_outbox_enqueue(
  p_sucursal_id uuid,
  p_event_type text,
  p_aggregate_type text,
  p_aggregate_id uuid,
  p_idempotency_key text,
  p_payload jsonb default '{}'::jsonb
) returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_id uuid;
begin
  if p_sucursal_id is null then raise exception 'Sucursal requerida'; end if;
  if p_event_type is null or length(trim(p_event_type)) < 3 then raise exception 'Tipo de evento inválido'; end if;
  insert into public.pos_command_outbox(sucursal_id,event_type,aggregate_type,aggregate_id,idempotency_key,payload)
  values(p_sucursal_id,trim(p_event_type),trim(p_aggregate_type),p_aggregate_id,p_idempotency_key,coalesce(p_payload,'{}'::jsonb))
  on conflict (sucursal_id,event_type,idempotency_key) where idempotency_key is not null
  do update set updated_at=now()
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.pos_outbox_claim(
  p_worker_id text,
  p_limit integer default 50,
  p_lease_seconds integer default 120
) returns setof public.pos_command_outbox
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  return query
  with candidates as (
    select id
    from public.pos_command_outbox
    where (status='pendiente' and available_at <= now())
       or (status='procesando' and locked_at < now() - make_interval(secs => greatest(30,p_lease_seconds)))
    order by created_at
    for update skip locked
    limit least(greatest(coalesce(p_limit,50),1),500)
  )
  update public.pos_command_outbox o
     set status='procesando', attempts=o.attempts+1, locked_at=now(), locked_by=left(coalesce(p_worker_id,'worker'),120), updated_at=now()
    from candidates c
   where o.id=c.id
  returning o.*;
end;
$$;

create or replace function public.pos_outbox_complete(p_id uuid, p_worker_id text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  update public.pos_command_outbox
     set status='completado', processed_at=now(), updated_at=now(), locked_at=null, locked_by=null, last_error=null
   where id=p_id and status='procesando' and (locked_by=p_worker_id or p_worker_id is null);
  return found;
end;
$$;

create or replace function public.pos_outbox_fail(p_id uuid, p_worker_id text, p_error text, p_retry_seconds integer default 30, p_max_attempts integer default 12)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  update public.pos_command_outbox
     set status=case when attempts >= greatest(1,p_max_attempts) then 'muerto' else 'pendiente' end,
         available_at=case when attempts >= greatest(1,p_max_attempts) then available_at else now()+make_interval(secs => greatest(5,p_retry_seconds)) end,
         last_error=left(coalesce(p_error,'error desconocido'),1000), updated_at=now(), locked_at=null, locked_by=null
   where id=p_id and status='procesando' and (locked_by=p_worker_id or p_worker_id is null);
  return found;
end;
$$;

create table if not exists public.pos_branch_job_locks (
  job_name text not null,
  sucursal_id uuid not null references public.saas_sucursales(id),
  locked_until timestamptz not null,
  worker_id text not null,
  updated_at timestamptz not null default now(),
  primary key(job_name,sucursal_id)
);

alter table public.pos_branch_job_locks enable row level security;
alter table public.pos_branch_job_locks force row level security;

create or replace function public.pos_try_branch_job_lock(p_job_name text, p_sucursal_id uuid, p_worker_id text, p_lease_seconds integer default 120)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  insert into public.pos_branch_job_locks(job_name,sucursal_id,locked_until,worker_id)
  values(trim(p_job_name),p_sucursal_id,now()+make_interval(secs => greatest(30,p_lease_seconds)),coalesce(p_worker_id,'worker'))
  on conflict(job_name,sucursal_id) do update
    set locked_until=excluded.locked_until, worker_id=excluded.worker_id, updated_at=now()
    where public.pos_branch_job_locks.locked_until < now();
  return found;
end;
$$;

revoke all on function public.pos_outbox_enqueue(uuid,text,text,uuid,text,jsonb) from public, anon, authenticated;
revoke all on function public.pos_outbox_claim(text,integer,integer) from public, anon, authenticated;
revoke all on function public.pos_outbox_complete(uuid,text) from public, anon, authenticated;
revoke all on function public.pos_outbox_fail(uuid,text,text,integer,integer) from public, anon, authenticated;
revoke all on function public.pos_try_branch_job_lock(text,uuid,text,integer) from public, anon, authenticated;
grant execute on function public.pos_outbox_enqueue(uuid,text,text,uuid,text,jsonb) to service_role;
grant execute on function public.pos_outbox_claim(text,integer,integer) to service_role;
grant execute on function public.pos_outbox_complete(uuid,text) to service_role;
grant execute on function public.pos_outbox_fail(uuid,text,text,integer,integer) to service_role;
grant execute on function public.pos_try_branch_job_lock(text,uuid,text,integer) to service_role;
