-- Las RPC POS validan el token de turno dentro de la función; deben ser
-- invocables por terminales PIN, que son anon a nivel de Supabase.
grant execute on function public.pos_open_cash_session(text, integer, text) to anon, authenticated;
grant execute on function public.pos_cash_movement(text, uuid, text, integer, text, text, text, text, text) to anon, authenticated;
grant execute on function public.pos_close_cash_session(text, uuid, integer, integer, integer, text, integer, text) to anon, authenticated;
grant execute on function public.pos_open_order(text, uuid, uuid, text) to anon, authenticated;

create or replace function public.pos_can(p_role public.app_role, p_views text[], p_action text)
returns boolean language sql immutable set search_path = public
as $$
  select case
    when p_role = 'admin' then true
    when p_action = 'cobrar' then ('caja' = any(coalesce(p_views, '{}')) or 'caja_propia' = any(coalesce(p_views, '{}')))
    when p_action in ('anular', 'caja_abrir') then 'caja' = any(coalesce(p_views, '{}'))
    when p_action = 'caja_ajuste' then 'caja' = any(coalesce(p_views, '{}'))
    when p_action = 'linea' then p_role = 'garzon' or 'caja' = any(coalesce(p_views, '{}'))
    else false
  end
$$;
