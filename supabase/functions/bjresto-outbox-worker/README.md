# `bjresto-outbox-worker`

Consumidor protegido del outbox transaccional de BJ-Resto.

## Flujo

1. Reclama hasta 50 eventos con `pos_outbox_claim` y un lease de 120 segundos.
2. En staging interno, registra sólo metadatos sanitizados en `pos_outbox_worker_audit`; no llama servicios externos.
3. Marca el evento como `completado` con `pos_outbox_complete`.
4. Ante un fallo transitorio, llama `pos_outbox_fail` con backoff y hasta 12 intentos.
5. Los eventos no soportados o agotados quedan visibles como `muerto` para alerta operativa.

## Seguridad

La función usa `SUPABASE_SERVICE_ROLE_KEY` únicamente en el runtime de Edge Functions. Nunca se importa desde el frontend. El payload enviado no contiene el JSON original del evento y excluye expresamente precios, importes, PINs, tokens y credenciales. Los precios efectivos siguen siendo autoridad de PostgreSQL y no se modifican en esta fase.

La función se despliega con `verify_jwt: true`; la invocación programada debe usar un JWT de servicio en el encabezado `Authorization`.

## Variables requeridas

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OUTBOX_WEBHOOK_URL` sólo será necesario al activar notificaciones externas en una fase posterior.

## Vista previa local

La función está desplegada en modo `internal_staging`. Se probaron dos workers concurrentes; uno reclamó y completó el evento sintético y el otro recibió cero eventos. No se debe añadir `SUPABASE_SERVICE_ROLE_KEY` al repositorio, al navegador ni a logs.
