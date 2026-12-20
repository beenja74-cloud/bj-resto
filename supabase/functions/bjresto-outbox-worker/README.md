# `bjresto-outbox-worker`

Consumidor del outbox transaccional de BJresto. Las solicitudes de reserva de BDM originadas desde la landing o desde la carta usan el mismo RPC y producen el mismo evento; el worker las notifica por Resend a Diego.

## Flujo

1. Reclama hasta 50 eventos con `pos_outbox_claim` y un lease de 120 segundos.
2. Para `reserva.solicitud_recibida`, consulta la sucursal y solo envía correo cuando el slug es `bdm-lounge`. Las demás sucursales y los cambios de estado no envían correo a Diego.
3. Lee la solicitud desde `local_reservas` y envía a `diego.almendras103@gmail.com` desde `BDM Lounge <reservas@bjresto.com>`. El correo aclara que la mesa aún no está confirmada.
4. Usa `Idempotency-Key` basado en el ID estable del evento, para que los reintentos no dupliquen el correo.
5. Registra auditoría sin nombre, correo, teléfono ni notas y completa el evento. Ante un error, registra el fallo y reintenta con backoff, hasta 12 intentos.

La landing y la carta pública de BDM montan `LocalAgenda`, y la función de servidor invoca el worker después de que Supabase confirma la persistencia. Si la notificación falla, la solicitud queda guardada y la interfaz pide reintentar; la misma solicitud no se duplica.

## Seguridad

El worker se despliega con `verify_jwt: false` porque las secret API keys modernas no son JWT. El handler valida el `apikey` con `withSupabase({ auth: "secret" })` antes de ejecutar. El servidor web es el único que invoca la función; el secret nunca se envía al navegador.

`SUPABASE_SERVICE_ROLE_KEY` y `RESEND_API_KEY` solo se leen en el runtime. La clave Resend debe ser de envío y estar restringida a `bjresto.com`; se configura como secret de la Edge Function con el nombre exacto `RESEND_API_KEY`. No guardar claves en Git, variables `VITE_*`, payloads, auditoría ni logs.

Los logs contienen únicamente metadatos sanitizados del evento. El cuerpo del correo se arma en memoria a partir de los datos autorizados para gestionar la reserva; no se conserva ni imprime en logs.

## Variables

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RESEND_API_KEY` (secret de Edge Function, envío desde `bjresto.com`)

El worker se activa al recibir una solicitud de reserva BDM. Los eventos fallidos quedan pendientes con backoff y se vuelven a intentar en una siguiente invocación; no hay un cron periódico del worker configurado en este proyecto.
