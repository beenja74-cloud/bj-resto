-- Fase 4 modo staging interno: auditoría mínima y sanitizada del worker.
create table if not exists public.pos_outbox_worker_audit (
  id uuid primary key default gen_random_uuid(),
  worker_id text not null,
  event_id uuid not null,
  sucursal_id uuid not null references public.saas_sucursales(id),
  event_type text not null,
  outcome text not null check (outcome in ('interno_completado','error')),
  error_message text,
  created_at timestamptz not null default now()
);
create index if not exists pos_outbox_worker_audit_created_idx
  on public.pos_outbox_worker_audit(created_at desc);
create index if not exists pos_outbox_worker_audit_branch_idx
  on public.pos_outbox_worker_audit(sucursal_id, created_at desc);
alter table public.pos_outbox_worker_audit enable row level security;
alter table public.pos_outbox_worker_audit force row level security;
revoke all on public.pos_outbox_worker_audit from public, anon, authenticated;
grant all on public.pos_outbox_worker_audit to service_role;
