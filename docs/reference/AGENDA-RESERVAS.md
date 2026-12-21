# Agenda y reservas por local

## Entrega y activación pendiente

Las pantallas están conectadas a seis RPCs del proyecto externo existente. No se creó infraestructura administrada adicional ni se aplicó SQL sobre restaurantes reales. `local-agenda-reservas.sql` es una referencia para revisar y promover como migración nueva en staging por quien administra la base externa; no es una migración aplicada ni reemplaza la historia canónica.

Dependencias: `saas_sucursales`, `pos_session_can_view_any`, `tenant_rls_can_access`, autenticación de correo del jefe. Validar su comportamiento con dos cuentas de locales diferentes antes de activar. Sin las RPCs la app muestra que el servicio no está habilitado y no presenta una reserva recibida.

## Recorrido

- Portal `/admin?tab=agenda`: crear, editar, guardar borradores, publicar/ocultar eventos; visualizar las últimas 200 reservas y confirmar/rechazar pendientes. Solicitudes y agenda se consultan siempre por slug con autorización vigente en PostgreSQL.
- `/restaurante/:slug`: agenda ordenada por día y solicitud de reserva.
- `/carta/:slug` y `/c/:slug`: «Agenda y reservas» abre una ventana, no navega ni desmonta la carta, no cambia el parámetro de mesa del QR ni el carrito.
- Flyer: enlace HTTPS externo, no descarga ni procesa HTML. Condiciones de un 2x1 se muestran como contenido; no cambian automáticamente precios ni descuentos del pedido.
- Reserva: nombre, teléfono, correo opcional, fecha/hora, personas, notas y autorización limitada a su gestión. Devuelve recibo sin datos personales. Nunca se confirma mesa automáticamente. El jefe contacta al cliente; no se envía email al propietario del SaaS ni correos automáticos al local.

## Pruebas antes de activar

1. Aplicar migración revisada en staging y probar dos jefes de sucursales distintas; cada uno debe poder leer sus borradores y reservas, nunca los de otro local.
2. Publicar un DJ y un menú del día; comprobar que borradores y eventos terminados no aparezcan públicamente.
3. Abrir un QR con `?mesa=`, agregar producto, abrir/cerrar agenda y verificar que mesa y pedido permanecen intactos.
4. Enviar una reserva, verificar una sola fila privada `local_reservas` al repetir el mismo request ID; confirmar desde el portal y eliminar sólo esa fila de prueba por su ID.
5. Comprobar que un visitante no puede leer, editar ni eliminar reservas y que no pueda cambiar estados por llamadas externas.

No se ha probado persistencia real ni emails, pues no hay conexión administrativa a la base externa para activar y verificar las nuevas RPCs.
