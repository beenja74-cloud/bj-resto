begin;

-- Terminales e intentos son operativos: ambas identidades se requieren y se
-- reconstruyen desde sucursal_id, sin asignar filas ambiguas a otra sucursal.
update public.payment_terminals t
   set tenant_id = s.restaurante_id
  from public.saas_sucursales s
 where s.id = t.sucursal_id
   and (t.tenant_id is null or t.tenant_id is distinct from s.restaurante_id);

update public.payment_intents i
   set tenant_id = s.restaurante_id
  from public.saas_sucursales s
 where s.id = i.sucursal_id
   and (i.tenant_id is null or i.tenant_id is distinct from s.restaurante_id);

do $migration$
begin
  if exists (
    select 1 from public.payment_terminals
     where sucursal_id is null or tenant_id is null
  ) or exists (
    select 1 from public.payment_intents
     where sucursal_id is null or tenant_id is null
  ) then
    raise exception 'Hay terminales o intentos sin lineage determinista; no se asignarán a una sucursal por defecto';
  end if;

  if exists (
    select 1
      from public.payment_intents
     where client_key is not null
     group by tenant_id, sucursal_id, client_key
    having count(*) > 1
  ) then
    raise exception 'Hay client_key duplicadas dentro de una sucursal; reconciliar antes de delimitar idempotencia';
  end if;
end
$migration$;

alter table public.payment_terminals
  alter column sucursal_id set not null,
  alter column sucursal_id drop default,
  alter column tenant_id set not null,
  alter column tenant_id drop default;

alter table public.payment_intents
  alter column sucursal_id set not null,
  alter column sucursal_id drop default,
  alter column tenant_id set not null,
  alter column tenant_id drop default;

-- La idempotencia no es global: una misma clave puede usarse en otra sucursal,
-- pero nunca duplicar el intento dentro de su pareja tenant/sucursal.
drop index if exists public.payment_intents_client_key_idx;
create unique index if not exists payment_intents_tenant_sucursal_client_key_uidx
  on public.payment_intents (tenant_id, sucursal_id, client_key)
  where client_key is not null;

-- Un intento sólo puede referir a una terminal de su misma sucursal y tenant.
create unique index if not exists payment_terminals_id_tenant_sucursal_uidx
  on public.payment_terminals (id, tenant_id, sucursal_id);
do $constraint$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'payment_intents_terminal_scope_fk'
       and conrelid = 'public.payment_intents'::regclass
  ) then
    alter table public.payment_intents
      add constraint payment_intents_terminal_scope_fk
      foreign key (terminal_id, tenant_id, sucursal_id)
      references public.payment_terminals (id, tenant_id, sucursal_id)
      on delete set null (terminal_id)
      not valid;
  end if;
end
$constraint$;
alter table public.payment_intents
  validate constraint payment_intents_terminal_scope_fk;

-- La fila de terminal se liga a la sucursal operativa devuelta por Postgres.
-- Incluso superadmins no pueden usar esta tabla como selector de otra sucursal.
create or replace function public.payment_terminal_enforce_operational_scope()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_scope record;
begin
  select * into v_scope from public.pos_scope_operativo();
  if v_scope.sucursal_id is null or v_scope.tenant_id is null then
    raise exception 'SUCURSAL_NO_OPERATIVA' using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    if old.sucursal_id is distinct from v_scope.sucursal_id
       or old.tenant_id is distinct from v_scope.tenant_id then
      raise exception 'La terminal no pertenece al tenant/sucursal operativos' using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and (
    old.sucursal_id is distinct from v_scope.sucursal_id
    or old.tenant_id is distinct from v_scope.tenant_id
  ) then
    raise exception 'La terminal no pertenece al tenant/sucursal operativos' using errcode = '42501';
  end if;

  if new.sucursal_id is not null and new.sucursal_id is distinct from v_scope.sucursal_id then
    raise exception 'No se puede crear ni mover una terminal fuera de la sucursal operativa' using errcode = '42501';
  end if;
  if new.tenant_id is not null and new.tenant_id is distinct from v_scope.tenant_id then
    raise exception 'No se puede crear ni mover una terminal fuera del tenant operativo' using errcode = '42501';
  end if;

  new.sucursal_id := v_scope.sucursal_id;
  new.tenant_id := v_scope.tenant_id;
  return new;
end
$function$;

drop trigger if exists payment_terminal_operational_scope_tg on public.payment_terminals;
create trigger payment_terminal_operational_scope_tg
before insert or update or delete on public.payment_terminals
for each row execute function public.payment_terminal_enforce_operational_scope();

-- La política restrictiva compara ambas claves y exige exactamente la sucursal
-- activa que el servidor resolvió para esta petición.
create or replace function public.pos_payment_scope_access(
  p_sucursal_id uuid,
  p_tenant_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $function$
  select p_sucursal_id is not null
     and p_tenant_id is not null
     and public.pos_sucursal_operativa(p_sucursal_id)
     and p_sucursal_id = public.pos_actor_sucursal()
     and exists (
       select 1
         from public.saas_sucursales s
        where s.id = p_sucursal_id
          and s.restaurante_id = p_tenant_id
     )
$function$;

grant execute on function public.pos_payment_scope_access(uuid, uuid) to anon, authenticated, service_role;

drop policy if exists tenant_cascade_boundary on public.payment_terminals;
create policy tenant_cascade_boundary on public.payment_terminals
  as restrictive for all to anon, authenticated
  using (public.pos_payment_scope_access(sucursal_id, tenant_id))
  with check (public.pos_payment_scope_access(sucursal_id, tenant_id));

drop policy if exists tenant_cascade_boundary on public.payment_intents;
create policy tenant_cascade_boundary on public.payment_intents
  as restrictive for all to anon, authenticated
  using (public.pos_payment_scope_access(sucursal_id, tenant_id))
  with check (public.pos_payment_scope_access(sucursal_id, tenant_id));

-- Los intents sólo se crean/actualizan por RPC protegido; la app no puede
-- saltarse las verificaciones de tenant/sucursal con DML directo.
revoke insert, update, delete on public.payment_intents from anon, authenticated;

create or replace function public.pos_payment_intent_create(
  p_token text,
  p_terminal_id uuid,
  p_client_key text,
  p_table_code text,
  p_amount numeric,
  p_tip numeric default 0,
  p_provider text default 'manual'
)
returns public.payment_intents
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v_actor record;
  v_scope record;
  v_terminal public.payment_terminals;
  v_intent public.payment_intents;
  v_key text := nullif(trim(coalesce(p_client_key, '')), '');
  v_provider text;
  v_table_code text := left(coalesce(p_table_code, ''), 20);
  v_tip numeric := greatest(coalesce(p_tip, 0), 0);
begin
  select * into v_actor from public.pos_authorize(p_token, 'cobrar');
  select * into v_scope from public.pos_scope_operativo();
  if v_scope.sucursal_id is null or v_scope.tenant_id is null then
    raise exception 'SUCURSAL_NO_OPERATIVA' using errcode = '42501';
  end if;
  if v_key is null then
    raise exception 'El cobro requiere una clave de idempotencia';
  end if;
  if p_amount is null or p_amount < 0 then
    raise exception 'El monto del intento no puede ser negativo';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(v_scope.tenant_id::text || ':' || v_scope.sucursal_id::text || ':' || v_key, 0)
  );

  select * into v_terminal
    from public.payment_terminals t
   where t.id = p_terminal_id
     and t.tenant_id = v_scope.tenant_id
     and t.sucursal_id = v_scope.sucursal_id
     and t.active is true
   for share;
  if not found then
    raise exception 'La máquina indicada no existe, está desactivada o no pertenece a la sucursal operativa' using errcode = '42501';
  end if;

  v_provider := coalesce(nullif(lower(trim(p_provider)), ''), v_terminal.provider);
  if v_provider is distinct from v_terminal.provider then
    raise exception 'El proveedor del cobro no coincide con la terminal';
  end if;

  select * into v_intent
    from public.payment_intents i
   where i.tenant_id = v_scope.tenant_id
     and i.sucursal_id = v_scope.sucursal_id
     and i.client_key = v_key
   for update;
  if found then
    if v_intent.terminal_id is distinct from v_terminal.id
       or v_intent.provider is distinct from v_provider
       or v_intent.amount is distinct from p_amount
       or v_intent.tip is distinct from v_tip
       or v_intent.table_code is distinct from v_table_code then
      raise exception 'La clave de idempotencia ya fue usada para otro cobro' using errcode = '23505';
    end if;
    raise exception 'INTENTO_EXISTENTE: no se inició un segundo cobro' using errcode = '23505';
  end if;

  insert into public.payment_intents (
    terminal_id, terminal_name, provider, client_key, table_code,
    amount, tip, status, actor_name, sucursal_id, tenant_id
  ) values (
    v_terminal.id, v_terminal.name, v_provider, v_key, v_table_code,
    p_amount, v_tip, 'pendiente', v_actor.name,
    v_scope.sucursal_id, v_scope.tenant_id
  )
  on conflict (tenant_id, sucursal_id, client_key) where client_key is not null
  do nothing
  returning * into v_intent;

  if not found then
    select * into v_intent
      from public.payment_intents i
     where i.tenant_id = v_scope.tenant_id
       and i.sucursal_id = v_scope.sucursal_id
       and i.client_key = v_key
     for update;
    if not found then
      raise exception 'No se pudo resolver el reintento del cobro';
    end if;
    if v_intent.terminal_id is distinct from v_terminal.id
       or v_intent.provider is distinct from v_provider
       or v_intent.amount is distinct from p_amount
       or v_intent.tip is distinct from v_tip
       or v_intent.table_code is distinct from v_table_code then
      raise exception 'La clave de idempotencia ya fue usada para otro cobro' using errcode = '23505';
    end if;
    raise exception 'INTENTO_EXISTENTE: no se inició un segundo cobro' using errcode = '23505';
  end if;

  return v_intent;
end
$function$;

-- Reserva idempotente con respuesta explícita: sólo quien inserta el primer
-- intento puede iniciar el dispositivo. Repeticiones reciben should_start=false.
create or replace function public.pos_payment_intent_begin(
  p_token text,
  p_terminal_id uuid,
  p_client_key text,
  p_table_code text,
  p_amount numeric,
  p_tip numeric default 0,
  p_provider text default 'manual'
)
returns table (intent_id uuid, should_start boolean, current_status text)
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v_actor record;
  v_scope record;
  v_intent public.payment_intents;
  v_key text := nullif(trim(coalesce(p_client_key, '')), '');
  v_provider text;
  v_table_code text := left(coalesce(p_table_code, ''), 20);
  v_tip numeric := greatest(coalesce(p_tip, 0), 0);
begin
  select * into v_actor from public.pos_authorize(p_token, 'cobrar');
  select * into v_scope from public.pos_scope_operativo();
  if v_scope.sucursal_id is null or v_scope.tenant_id is null then
    raise exception 'SUCURSAL_NO_OPERATIVA' using errcode = '42501';
  end if;
  if v_key is null or p_amount is null or p_amount < 0 then
    raise exception 'Cobro inválido o sin clave de idempotencia';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(v_scope.tenant_id::text || ':' || v_scope.sucursal_id::text || ':' || v_key, 0)
  );

  select * into v_intent
    from public.payment_intents i
   where i.tenant_id = v_scope.tenant_id
     and i.sucursal_id = v_scope.sucursal_id
     and i.client_key = v_key
   for update;
  if found then
    select t.provider into v_provider
      from public.payment_terminals t
     where t.id = p_terminal_id
       and t.tenant_id = v_scope.tenant_id
       and t.sucursal_id = v_scope.sucursal_id
       and t.active is true;
    if not found then
      raise exception 'La máquina indicada no existe, está desactivada o no pertenece a la sucursal operativa' using errcode = '42501';
    end if;
    if coalesce(nullif(lower(trim(p_provider)), ''), v_provider) is distinct from v_provider
       or v_intent.terminal_id is distinct from p_terminal_id
       or v_intent.provider is distinct from v_provider
       or v_intent.amount is distinct from p_amount
       or v_intent.tip is distinct from v_tip
       or v_intent.table_code is distinct from v_table_code then
      raise exception 'La clave de idempotencia ya fue usada para otro cobro' using errcode = '23505';
    end if;
    return query select v_intent.id, false, v_intent.status;
    return;
  end if;

  v_intent := public.pos_payment_intent_create(
    p_token, p_terminal_id, v_key, p_table_code, p_amount, p_tip, p_provider
  );
  return query select v_intent.id, true, v_intent.status;
end
$function$;

revoke all on function public.pos_payment_intent_begin(text, uuid, text, text, numeric, numeric, text) from public;
grant execute on function public.pos_payment_intent_begin(text, uuid, text, text, numeric, numeric, text) to authenticated, service_role;

create or replace function public.pos_payment_intent_update(
  p_token text,
  p_intent_id uuid,
  p_status text,
  p_external_id text default null,
  p_auth_code text default null,
  p_card_last4 text default null,
  p_card_brand text default null,
  p_error_detail text default null,
  p_raw jsonb default '{}'
)
returns public.payment_intents
language plpgsql
volatile
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  v_actor record;
  v_scope record;
  v_intent public.payment_intents;
  v_status text := lower(coalesce(trim(p_status), ''));
  v_raw jsonb := coalesce(p_raw, '{}');
  k text;
begin
  if v_status not in ('aprobado', 'rechazado', 'anulado', 'expirado') then
    raise exception 'Estado de intento no permitido: %', p_status;
  end if;

  if v_status = 'anulado' then
    select * into v_actor from public.pos_authorize(p_token, 'anular');
  else
    select * into v_actor from public.pos_authorize(p_token, 'cobrar');
  end if;
  select * into v_scope from public.pos_scope_operativo();
  if v_scope.sucursal_id is null or v_scope.tenant_id is null then
    raise exception 'SUCURSAL_NO_OPERATIVA' using errcode = '42501';
  end if;

  select * into v_intent
    from public.payment_intents i
   where i.id = p_intent_id
     and i.tenant_id = v_scope.tenant_id
     and i.sucursal_id = v_scope.sucursal_id
   for update;
  if not found then
    raise exception 'Intento de pago no encontrado en la sucursal operativa' using errcode = '42501';
  end if;

  if v_intent.status = 'aprobado' and v_status <> 'anulado'
     and not public.pos_is_admin(p_token) then
    raise exception 'Un intento aprobado sólo lo puede cambiar un administrador';
  end if;

  -- Nunca guardamos credenciales en la respuesta cruda.
  if jsonb_typeof(v_raw) = 'object' then
    for k in select jsonb_object_keys(v_raw) loop
      if lower(k) similar to '%(secret|token|api_key|apikey|authorization|password)%' then
        v_raw := v_raw - k;
      end if;
    end loop;
  else
    v_raw := '{}';
  end if;

  update public.payment_intents i set
    status = v_status,
    external_id = coalesce(nullif(p_external_id, ''), i.external_id),
    auth_code = coalesce(nullif(p_auth_code, ''), i.auth_code),
    card_last4 = coalesce(nullif(p_card_last4, ''), i.card_last4),
    card_brand = coalesce(nullif(p_card_brand, ''), i.card_brand),
    error_detail = coalesce(nullif(p_error_detail, ''), i.error_detail),
    raw = v_raw,
    actor_name = coalesce(v_actor.name, i.actor_name),
    updated_at = now()
   where i.id = p_intent_id
     and i.tenant_id = v_scope.tenant_id
     and i.sucursal_id = v_scope.sucursal_id
  returning i.* into v_intent;

  if not found then
    raise exception 'Intento de pago fuera de la sucursal operativa' using errcode = '42501';
  end if;
  return v_intent;
end
$function$;

commit;
