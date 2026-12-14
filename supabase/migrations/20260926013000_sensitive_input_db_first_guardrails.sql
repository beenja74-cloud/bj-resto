-- Guardrails DB-first para datos sensibles de personal.
-- El cliente sólo puede enviar texto por HTTPS; PostgreSQL/Vault decide
-- validez, canonización, unicidad, permisos, rate-limit y persistencia.

begin;

-- Nunca exponer el índice privado ni sus helpers criptográficos al cliente.
revoke all on public.staff_rut_private from public, anon, authenticated;
revoke all on function public.staff_rut_canonical(text) from public, anon, authenticated;
revoke all on function public.staff_rut_hash(text) from public, anon, authenticated;

-- Las únicas entradas públicas son fachadas que validan dentro de la base:
-- localizar sólo devuelve sucursales públicas; login sólo emite sesión después
-- de comprobar RUT-HMAC + PIN + sucursal + estado.
revoke all on function public.staff_rut_localizar(text) from public;
grant execute on function public.staff_rut_localizar(text) to anon, authenticated;
revoke all on function public.staff_login(text, text, text) from public;
grant execute on function public.staff_login(text, text, text) to anon, authenticated, service_role;

-- Los datos sensibles no deben aparecer en logs funcionales de la aplicación.
-- La tabla de intentos conserva sólo resultado, origen técnico y fingerprint
-- de rate-limit; nunca RUT, PIN, correo ni payload.
revoke all on public.staff_login_attempts from public, anon, authenticated;
revoke all on public.staff_identity_attempts from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
