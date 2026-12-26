-- El rol anon no participa en el POS; sólo la sesión autenticada del personal
-- puede consultar el cliente puntual para el reconocimiento QR.
revoke all on function public.pos_cliente_qr_buscar(text) from public, anon;
grant execute on function public.pos_cliente_qr_buscar(text) to authenticated, service_role;
