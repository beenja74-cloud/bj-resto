-- Las sesiones POS por PIN son anónimas a nivel Supabase, pero llevan un
-- token propio validado por pos_authorize. El trigger de caja debe aceptar
-- sólo operaciones que ya pasaron esa autorización, no bloquearlas por no
-- tener un JWT de administrador.
create or replace function public.pos_cash_session_guard()
returns trigger
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if nullif(current_setting('app.pos_staff_id', true), '') is null
     and not public.pos_session_can_view_any(array['caja','finanzas','admin']) then
    raise exception 'Sin permiso para abrir o cerrar la caja';
  end if;

  if tg_op = 'UPDATE' and old.status = 'cerrada' and new.status = 'abierta'
     and not public.pos_is_admin(null) then
    raise exception 'Sólo un administrador puede reabrir una caja cerrada';
  end if;

  if new.status = 'cerrada' and new.closed_at is null then
    new.closed_at := now();
  end if;
  return new;
end;
$$;

create or replace function public.pos_open_cash_session(
  p_token text, p_opening_amount int, p_client_key text default null
) returns public.cash_sessions
language plpgsql security definer set search_path = public, extensions
as $$
declare v_actor record; v_session public.cash_sessions;
begin
  select * into v_actor from public.pos_authorize(p_token, 'caja_abrir');
  perform set_config('app.pos_staff_id', v_actor.staff_id::text, true);
  if p_client_key is not null then
    select * into v_session from public.cash_sessions where client_key = p_client_key;
    if found then return v_session; end if;
  end if;
  if exists (select 1 from public.cash_sessions cs
             where cs.status = 'abierta'
               and cs.sucursal_id = public.pos_actor_sucursal()) then
    raise exception 'Ya existe una caja abierta. Ciérrala antes de abrir otra.';
  end if;
  insert into public.cash_sessions (opening_amount, opened_by, opened_by_name, client_key)
  values (greatest(0, coalesce(p_opening_amount, 0)), v_actor.staff_id, v_actor.name, p_client_key)
  returning * into v_session;
  return v_session;
end;
$$;

create or replace function public.pos_close_cash_session(
  p_token text, p_session_id uuid, p_counted_cash int, p_counted_card int,
  p_counted_transfer int, p_notes text, p_expected_cash int, p_client_key text default null
) returns public.cash_sessions
language plpgsql security definer set search_path = public, extensions
as $$
declare v_actor record; v_session public.cash_sessions; v_diff int;
begin
  select * into v_actor from public.pos_authorize(p_token, 'caja_abrir');
  perform set_config('app.pos_staff_id', v_actor.staff_id::text, true);
  if p_client_key is not null then
    select * into v_session from public.cash_sessions where close_key = p_client_key;
    if found then return v_session; end if;
  end if;
  select * into v_session from public.cash_sessions where id = p_session_id for update;
  if not found or v_session.status <> 'abierta' then raise exception 'No hay una caja abierta para cerrar'; end if;
  v_diff := coalesce(p_counted_cash, 0) - coalesce(p_expected_cash, 0);
  if v_diff <> 0 and (p_notes is null or length(trim(p_notes)) = 0) then
    raise exception 'Hay una diferencia de %; deja una nota explicando el motivo antes de cerrar', v_diff;
  end if;
  update public.cash_sessions set status = 'cerrada', closed_at = now(), closed_by = v_actor.staff_id,
    closed_by_name = v_actor.name, counted_cash = p_counted_cash, counted_card = p_counted_card,
    counted_transfer = p_counted_transfer, notes = p_notes, close_key = p_client_key
  where id = p_session_id returning * into v_session;
  return v_session;
end;
$$;

revoke all on function public.pos_open_cash_session(text, integer, text) from public;
grant execute on function public.pos_open_cash_session(text, integer, text) to anon, authenticated;
revoke all on function public.pos_close_cash_session(text, uuid, integer, integer, integer, text, integer, text) from public;
grant execute on function public.pos_close_cash_session(text, uuid, integer, integer, integer, text, integer, text) to anon, authenticated;
