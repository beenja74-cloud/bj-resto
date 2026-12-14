# Verificación Fase 3 — integración server-side del POS

**Fecha:** 11 de septiembre de 2026  
**Proyecto Supabase:** `nvbrgayfxauqbzwhynmb`  
**Estado:** implementación completada; pendiente E2E protegido en staging.

## Cambios realizados

El alta de líneas del POS fue migrada desde una inserción directa en `order_lines` a la RPC `pos_order_line_create`. La operación envía únicamente pedido, producto, cantidad, modificadores, asiento y `client_key`; no envía precio ni nombre como autoridad persistente.

La cola offline guarda la misma operación RPC y conserva el `client_key` durante los reintentos. Si la primera llamada llegó al servidor pero la respuesta se perdió, el reintento devuelve la línea existente en lugar de crear otra.

La migración incremental `20260911190001_phase3_server_order_line_seat` conserva `seat` y mantiene el trigger `trg_pos_order_line_server_price`. La migración anterior de Fase 2 permanece como historia aplicada; la modificación de firma se registró como parche incremental, sin repetir migraciones remotas.

## Validaciones locales

- Contrato Fase 3: aprobado.
- Contrato Fase 1: aprobado.
- Contrato del worker: aprobado.
- Pruebas focalizadas de Fase 3 y cola offline: **4 pruebas aprobadas**.
- TypeScript: aprobado.

## Validación remota

La migración incremental fue aplicada en Supabase. La RPC `pos_order_line_create` quedó disponible con la firma que conserva asiento y `client_key`. Los índices por sucursal y el trigger de precio servidor permanecen activos.

## Pendiente de staging

La prueba local no puede sustituir una sesión POS autenticada real. Antes de producción se debe ejecutar en staging:

1. Dos llamadas simultáneas con el mismo `client_key`.
2. Reintento después de perder la respuesta HTTP.
3. Doble dispositivo y doble clic.
4. Cambio de sucursal durante una cola offline.
5. Confirmación de que nombre y precio devueltos corresponden al catálogo server-side.
