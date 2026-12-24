begin;

-- Extiende el outbox existente; no crea una cola paralela.
-- La sucursal es la fuente autoritativa del tenant. El payload debe seguir sin PII,
-- tokens ni secretos. Consumidores remotos deben tratar la entrega como al menos una vez.

alter table public.pos_command_outbox
  add column if not exists tenant_id uuid,
  add column if not exists schema_version smallint,
  add column if not exists occurred_at timestamptz,
  add column if not exists aggregate_version bigint,
  add column if not exists correlation_id uuid,
  add column if not exists causation_id uuid,
  add column if not exists branch_seq bigint;

-- Backfill tenant desde la relación canónica sucursal -> restaurante/tenant.
update public.pos_command_outbox o
   set tenant_id = s.restaurante_id
  from public.saas_sucursales s
 where s.id = o.sucursal_id
   and o.tenant_id is null;

-- Da un orden reproducible a las filas históricas. La secuencia nueva se asigna
-- bajo lock por sucursal y sólo a eventos efectivamente insertados.
with ranked as (
  select id,
         row_number() over (partition by sucursal_id order by created_at, id)::bigint as seq
    from public.pos_command_outbox
   where branch_seq is null
)
update public.pos_command_outbox o
   set branch_seq = ranked.seq
  from ranked
 where ranked.id = o.id;

update public.pos_command_outbox
   set schema_version = coalesce(schema_version, 1),
       occurred_at = coalesce(occurred_at, created_at, now()),
       correlation_id = coalesce(correlation_id, event_id)
 where schema_version is null
    or occurred_at is null
    or correlation_id is null;

create table if not exists public.pos_outbox_branch_sequences (
  sucursal_id uuid primary key,
  tenant_id uuid not null,
  last_seq bigint not null default 0 check (last_seq >= 0),
  updated_at timestamptz not null default now(),
  constraint pos_outbox_branch_sequences_branch_tenant_fk
    foreign key (sucursal_id, tenant_id)
    references public.saas_sucursales(id, restaurante_id)
    on delete cascade
);

alter table public.pos_outbox_branch_sequences enable row level security;
revoke all on table public.pos_outbox_branch_sequences from public, anon, authenticated, service_role;

insert into public.pos_outbox_branch_sequences(sucursal_id, tenant_id, last_seq)
select o.sucursal_id, s.restaurante_id, max(o.branch_seq)
  from public.pos_command_outbox o
  join public.saas_sucursales s on s.id = o.sucursal_id
 group by o.sucursal_id, s.restaurante_id
on conflict (sucursal_id) do update
  set tenant_id = excluded.tenant_id,
      last_seq = greatest(public.pos_outbox_branch_sequences.last_seq, excluded.last_seq),
      updated_at = now();

alter table public.pos_command_outbox
  alter column tenant_id set not null,
  alter column schema_version set default 1,
  alter column schema_version set not null,
  alter column occurred_at set default now(),
  alter column occurred_at set not null,
  alter column correlation_id set not null,
  alter column branch_seq set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.pos_command_outbox'::regclass
       and conname = 'pos_command_outbox_branch_tenant_fk'
  ) then
    alter table public.pos_command_outbox
      add constraint pos_command_outbox_branch_tenant_fk
      foreign key (sucursal_id, tenant_id)
      references public.saas_sucursales(id, restaurante_id)
      on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.pos_command_outbox'::regclass
       and conname = 'pos_command_outbox_schema_version_check'
  ) then
    alter table public.pos_command_outbox
      add constraint pos_command_outbox_schema_version_check
      check (schema_version > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.pos_command_outbox'::regclass
       and conname = 'pos_command_outbox_aggregate_version_check'
  ) then
    alter table public.pos_command_outbox
      add constraint pos_command_outbox_aggregate_version_check
      check (aggregate_version is null or aggregate_version > 0);
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.pos_command_outbox'::regclass
       and conname = 'pos_command_outbox_branch_seq_check'
  ) then
    alter table public.pos_command_outbox
      add constraint pos_command_outbox_branch_seq_check
      check (branch_seq > 0);
  end if;
end;
$$;

create unique index if not exists pos_command_outbox_branch_seq_uidx
  on public.pos_command_outbox(sucursal_id, branch_seq);

create or replace function public.pos_outbox_enqueue_v2(
  p_sucursal_id uuid,
  p_event_type text,
  p_aggregate_type text,
  p_aggregate_id uuid,
  p_idempotency_key text,
  p_payload jsonb default '{}'::jsonb,
  p_schema_version smallint default 1,
  p_occurred_at timestamptz default now(),
  p_aggregate_version bigint default null,
  p_correlation_id uuid default null,
  p_causation_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_tenant_id uuid;
  v_last_seq bigint;
  v_branch_seq bigint;
  v_event_id uuid := gen_random_uuid();
  v_id uuid;
  v_existing public.pos_command_outbox%rowtype;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
begin
  if p_sucursal_id is null then
    raise exception 'Sucursal requerida' using errcode = '22004';
  end if;
  if p_event_type is null or length(trim(p_event_type)) not between 3 and 80 then
    raise exception 'Tipo de evento inválido' using errcode = '22023';
  end if;
  if p_aggregate_type is null or length(trim(p_aggregate_type)) not between 2 and 60 then
    raise exception 'Tipo de agregado inválido' using errcode = '22023';
  end if;
  if p_schema_version is null or p_schema_version < 1 then
    raise exception 'Versión de esquema inválida' using errcode = '22023';
  end if;
  if p_aggregate_version is not null and p_aggregate_version < 1 then
    raise exception 'Versión de agregado inválida' using errcode = '22023';
  end if;

  select s.restaurante_id
    into v_tenant_id
    from public.saas_sucursales s
   where s.id = p_sucursal_id;
  if not found then
    raise exception 'Sucursal inexistente' using errcode = '23503';
  end if;

  -- El registro actúa como mutex transaccional por sucursal. El contador y la
  -- fila del evento se confirman o revierten juntos; los retries no consumen seq.
  insert into public.pos_outbox_branch_sequences(sucursal_id, tenant_id, last_seq)
  values (p_sucursal_id, v_tenant_id, 0)
  on conflict (sucursal_id) do nothing;

  select last_seq
    into v_last_seq
    from public.pos_outbox_branch_sequences
   where sucursal_id = p_sucursal_id
   for update;

  if p_idempotency_key is not null then
    select *
      into v_existing
      from public.pos_command_outbox
     where sucursal_id = p_sucursal_id
       and event_type = trim(p_event_type)
       and idempotency_key = p_idempotency_key
     for update;

    if found then
      if v_existing.tenant_id is distinct from v_tenant_id
         or v_existing.aggregate_type is distinct from trim(p_aggregate_type)
         or v_existing.aggregate_id is distinct from p_aggregate_id
         or v_existing.payload is distinct from v_payload
         or v_existing.schema_version is distinct from p_schema_version
         or v_existing.aggregate_version is distinct from p_aggregate_version
         or (p_correlation_id is not null and v_existing.correlation_id is distinct from p_correlation_id)
         or v_existing.causation_id is distinct from p_causation_id then
        raise exception 'IDEMPOTENCY_CONFLICT: clave reutilizada con otro contenido'
          using errcode = '23505';
      end if;
      return v_existing.id;
    end if;
  end if;

  update public.pos_outbox_branch_sequences
     set last_seq = last_seq + 1,
         updated_at = now()
   where sucursal_id = p_sucursal_id
  returning last_seq into v_branch_seq;

  insert into public.pos_command_outbox (
    event_id,
    sucursal_id,
    tenant_id,
    event_type,
    aggregate_type,
    aggregate_id,
    idempotency_key,
    payload,
    schema_version,
    occurred_at,
    aggregate_version,
    correlation_id,
    causation_id,
    branch_seq
  ) values (
    v_event_id,
    p_sucursal_id,
    v_tenant_id,
    trim(p_event_type),
    trim(p_aggregate_type),
    p_aggregate_id,
    p_idempotency_key,
    v_payload,
    p_schema_version,
    coalesce(p_occurred_at, now()),
    p_aggregate_version,
    coalesce(p_correlation_id, v_event_id),
    p_causation_id,
    v_branch_seq
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- Compatibilidad para las migraciones/RPCs existentes. La sucursal sigue
-- derivando tenant_id en servidor y el mismo lock serializa asignación de seq.
create or replace function public.pos_outbox_enqueue(
  p_sucursal_id uuid,
  p_event_type text,
  p_aggregate_type text,
  p_aggregate_id uuid,
  p_idempotency_key text,
  p_payload jsonb default '{}'::jsonb
) returns uuid
language sql
security definer
set search_path = public, extensions
as $$
  select public.pos_outbox_enqueue_v2(
    p_sucursal_id,
    p_event_type,
    p_aggregate_type,
    p_aggregate_id,
    p_idempotency_key,
    p_payload
  );
$$;

revoke all on function public.pos_outbox_enqueue_v2(uuid,text,text,uuid,text,jsonb,smallint,timestamptz,bigint,uuid,uuid)
  from public, anon, authenticated;
revoke all on function public.pos_outbox_enqueue(uuid,text,text,uuid,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.pos_outbox_enqueue_v2(uuid,text,text,uuid,text,jsonb,smallint,timestamptz,bigint,uuid,uuid)
  to service_role;
grant execute on function public.pos_outbox_enqueue(uuid,text,text,uuid,text,jsonb)
  to service_role;

comment on column public.pos_command_outbox.branch_seq is
  'Secuencia monotónica por sucursal asignada bajo lock transaccional; no implica entrega en orden por sí sola.';
comment on column public.pos_command_outbox.aggregate_version is
  'Versión del agregado productor, nullable para eventos históricos o sin versión explícita.';
comment on function public.pos_outbox_enqueue_v2(uuid,text,text,uuid,text,jsonb,smallint,timestamptz,bigint,uuid,uuid) is
  'Encola en el outbox existente con envelope versionado, tenant derivado de sucursal e idempotencia estricta.';

commit;
