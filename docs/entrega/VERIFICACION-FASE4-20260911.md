# Verificación Fase 4 — worker interno de staging

**Fecha:** 11 de septiembre de 2026  
**Proyecto Supabase:** `nvbrgayfxauqbzwhynmb`  
**Edge Function:** `bjresto-outbox-worker`  
**Estado:** completa en modo interno de staging.

## Implementación

Se creó `pos_outbox_worker_audit` con RLS forzado y acceso únicamente para `service_role`. La tabla conserva sólo `worker_id`, `event_id`, sucursal, tipo de evento, resultado y fecha; no guarda el payload original, precios, importes, PINs, tokens ni credenciales.

El worker fue redeployado como versión 2, permanece con `verify_jwt=true` y opera en modo `internal_staging`: reclama eventos, registra la auditoría mínima y los marca como completados. No llama webhooks externos.

## Prueba concurrente

Se insertó un evento sintético de staging con idempotency key exclusiva y se ejecutaron dos invocaciones simultáneas con JWT válido:

| Worker | Reclamados | Completados | Resultado            |
| ------ | ---------: | ----------: | -------------------- |
| A      |          1 |           1 | Procesó el evento    |
| B      |          0 |           0 | No duplicó el evento |

La consulta posterior confirmó: `status = completado`, `attempts = 1` y `audit_rows = 1`. Los registros sintéticos de outbox y auditoría fueron eliminados después de verificar el resultado; no quedaron residuos de prueba.

## Resultado

Fase 4 completa para el modo interno solicitado. La activación de notificaciones externas mediante `OUTBOX_WEBHOOK_URL` queda como opción futura, no como requisito del modo actual.
