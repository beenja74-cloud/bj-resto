# Arquitectura de clientes, fidelización, premios y concursos

**Estado:** decisión de diseño para implementación gradual. El ledger persistente y la atribución de compras pagadas a perfiles no están habilitados en el código revisado; este documento no autoriza nuevas migraciones ni cambios al checkout.

## Decisión de almacenamiento

BJresto conservará por ahora el proyecto Supabase/PostgreSQL compartido. La separación será por dominio: cada módulo será dueño de sus tablas, RPC, reglas y despliegue. Los demás módulos usarán contratos de servicio o eventos, no consultas directas a tablas privadas.

No se creará ahora una segunda base física ni una tabla paralela de clientes o premios. El esquema `public` existente seguirá alojando los flujos actuales mientras se confirma el estado real de producción y QA. Un esquema PostgreSQL o una base independiente se evaluarán cuando un servicio tenga contrato estable, autenticación servicio-a-servicio, métricas, migración reconciliada y rollback.

## Propiedad de cada dominio

| Dominio                            | Responsabilidad y datos propios                                                                                                                                                                                          | Estado actual                                                                                                                                                                                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clientes y privacidad              | Perfil local, medios de contacto, identidad verificada, consentimientos por finalidad y solicitudes de privacidad. Mantiene el alcance de sucursal/programa y no fusiona clientes por coincidencia de teléfono o correo. | `pos_clientes`, visitas y solicitudes son legado; RESTO-SAAS tiene además identidad Auth y membresía por tenant, aún sin vínculo verificado a la ficha POS.                                                                                               |
| Fidelización                       | Programas y versiones de reglas, cuentas, ledger inmutable, saldos proyectados, inbox idempotente, reservas y canjes.                                                                                                    | `src/modules/fidelidad/ledger.ts` contiene planificadores puros. No existe adaptador persistente ni consumidor de compras pagadas.                                                                                                                        |
| Premios POS                        | Beneficios operativos emitidos por visitas, cupones y solicitudes de premio asociadas al flujo de salón/carta.                                                                                                           | Hay tablas/RPC y consumidores heredados, entre ellos `pos_cliente_beneficios`, `pos_cliente_beneficios_otorgados`, `pos_cliente_descuentos`, `pos_premio_*` y `pos_cupon_*`. No se reemplazarán hasta inventariar sus contratos vivos.                    |
| Concursos                          | Bases y versiones, periodo, inscripciones, validación de elegibilidad, selección de ganadores, acta del sorteo, adjudicación y reclamos.                                                                                 | No hay motor de inscripciones ni sorteos. `consentimiento_concurso` es sólo un consentimiento; no representa una participación.                                                                                                                           |
| Eventos y publicaciones de landing | Eventos y promociones de una sucursal, fechas, estado público, flyer visual y enlaces de detalle.                                                                                                                        | `local_eventos` y `AgendaAdmin` ya son el dominio de eventos. La agenda pública muestra los registros publicados y vigentes. El acceso desde DevTeam abrirá el gestor operativo para una sucursal seleccionada, en vez de copiar su CRUD al panel global. |
| Comunicaciones                     | Entrega por canal, preferencias por finalidad, plantillas, listas permitidas, bajas, reintentos y métricas sanitizadas.                                                                                                  | No hay motor de newsletter por correo en este alcance. Un flyer publicado en la landing no implica permiso para enviar email o WhatsApp.                                                                                                                  |

Los nombres de tablas mencionados como futuros componentes de fidelización o concursos son conceptos, no DDL aprobado. Los flujos POS existentes siguen siendo los escritores mientras no haya un corte migrado y reconciliado.

**Estado remoto comprobado en lectura, 24-12-2026 (RESTO-SAAS, ref `nvbrgayfxauqbzwhynmb`):** existen `customer_identity` y `customer_business_membership`, junto con RPC para crear identidad Auth y unirse/salir/listar membresías. La membresía es por `tenant_id`, no por sucursal; las políticas visibles sólo permiten que la identidad lea sus propias filas. No hay FK de estas tablas a `pos_clientes` ni RPC verificada que vincule una ficha POS. También existe `pos_outbox_enqueue_v2`, pero el `pos_checkout` remoto consultado no emite `commerce.order.paid` ni invoca esa RPC, y `payments` no tiene columna de cliente. Esto es scaffolding de identidad/membresía y de outbox versionado, no evidencia de portal de saldos, enlace de compras ni fidelización nueva. La configuración del proveedor Google no se pudo verificar por el conector; el adjunto del usuario reporta `Unsupported provider: missing OAuth secret`, que debe resolverse directamente en Auth de Supabase sin compartir el secreto por chat.

## Identidad, alcance y privacidad

El cliente operativo actual es local a la sucursal y la unicidad usa `(sucursal_id, telefono)`. Una cuenta compartida por varias sucursales sólo podrá existir después de un vínculo de identidad verificada y una decisión explícita del tenant. No se fusionarán historiales por teléfono, correo, nombre ni por una coincidencia de caja.

Toda escritura deriva el tenant, la sucursal y el actor desde la sesión y los RPC canónicos. Los IDs enviados por el navegador sirven para seleccionar recursos, no para autorizar. Las filas relacionadas deben incluir `tenant_id` y usar claves foráneas compuestas con `sucursal_id` cuando el dato pertenezca a un local. `sucursal_id` podrá ser nulo únicamente para datos compartidos por todo el tenant mediante una regla explícita.

El dominio de clientes conserva PII y consentimientos. Fidelización recibirá referencias opacas y el estado mínimo de consentimiento que necesite. Los eventos de venta no llevarán nombres, teléfonos, correos, notas, tokens ni líneas completas de productos.

## Flujo propuesto de fidelización

1. Pedidos/caja publica una compra sólo después de confirmar el estado financiero canónico. El cambio financiero y el evento se escriben juntos en el `pos_command_outbox` existente.
2. El evento versionado incluye IDs, tenant, sucursal, tipo, fecha, clave idempotente y sólo hechos pagados necesarios. El productor autorizado calcula el total elegible; el cliente web no puede proponerlo.
3. El consumidor de fidelización reclama la compra en una inbox con clave única por consumidor/evento. Un evento repetido produce ACK sin otro abono. Una misma clave con otro payload es un conflicto de integridad.
4. En una transacción de fidelización se fija la versión de la regla, se agrega el asiento append-only y se actualiza una proyección reconstruible. Las devoluciones y ajustes agregan asientos compensatorios ligados a la fuente; nunca se edita historia.
5. Recompensas y canjes tienen versiones inmutables. El canje reserva saldo y emite un token de un solo uso; checkout vuelve a validar y consumir el beneficio en servidor de forma atómica.
6. Primero se opera en modo sombra de lectura/comparación. La escritura se cambia por tenant o sucursal después de conciliar sellos, tokens, beneficios y descuentos. No habrá doble escritura activa.

`pos_command_outbox` se evoluciona de forma compatible. No se crea otra cola. La entrega se considera al menos una vez, con inbox idempotente, reintentos, dead-letter queue y replay auditado. La migración de fidelización permanece bloqueada hasta inspeccionar el esquema vivo, las firmas/grants de RPC y los productores de pago/devolución en QA autorizado.

## Separación entre premios y concursos

Una recompensa de fidelización es una definición versionada que se reclama contra una cuenta y se consume en checkout. Un beneficio legado por visitas es una emisión operativa que debe reconciliarse antes de mapearla al ledger. Un premio de salón/carta sigue el contrato POS actual. Un premio de concurso se adjudica a una inscripción ganadora y debe registrar la regla, el método de selección, la fecha, el actor y la evidencia del resultado.

El consentimiento para participar se guarda con su finalidad y versión en el dominio de clientes. La inscripción al concurso se guarda en el dominio de concursos, con identificador idempotente, periodo y reglas de elegibilidad. Aceptar el consentimiento no crea una inscripción. Revocar el consentimiento detiene nuevas comunicaciones según la política y no borra automáticamente la evidencia histórica de una adjudicación válida.

Una adjudicación de concurso podrá solicitar la emisión de una recompensa de fidelización mediante un comando o evento tipado. El motor de concursos no escribirá directamente en el ledger ni en las tablas POS.

## Evolución por fases

1. **Inventario en QA:** consultar definición viva de RPC, grants, RLS, constraints, triggers, `pos_clientes`, beneficios, descuentos, premios, cupones y estados de canje; revisar checkout, devoluciones y outbox. No ejecutar cambios en producción.
2. **Contratos:** acordar identidad y consentimiento, eventos de compra/devolución, unidades, dinero elegible, política de reversa, scope por sucursal y estados de recompensa. Añadir validadores runtime y pruebas negativas de tenant.
3. **Ledger persistente:** implementar inbox, ledger append-only y proyección reconstruible en una transacción propia. Probar duplicados, payload conflictivo, caída tras commit, devolución parcial y aislamiento A→B.
4. **Modo sombra:** comparar resultados con sellos, visitas, tokens y otorgamientos sin cambiar el saldo mostrado ni entregar premios duplicados. Conciliar diferencias y aprobar una migración determinista.
5. **Canje y portal:** integrar reserva/consumo con checkout y luego habilitar identidad del cliente con OTP o enlace de corta duración, límites de intentos y respuesta que no enumere teléfonos.
6. **Concursos:** diseñar y probar el ciclo de inscripción, cierre, selección reproducible, auditoría, comunicación y reclamo como servicio separado.
7. **Extracción física:** considerar schema o base propia sólo después de demostrar independencia, seguridad servicio-a-servicio, operación, métricas, backup, replay y rollback.

## Criterios para habilitar una fase

- Pruebas de idempotencia en el repositorio y el consumidor, no sólo mocks de UI.
- Casos negativos para tenant distinto, sucursal no elegible, actor sin capacidad, token vencido/reutilizado y cliente sin consentimiento aplicable.
- Conciliación de saldos legado sin diferencias inexplicadas y una sola autoridad de escritura por scope.
- RLS, claves tenant-aware, límites de consulta, datos de eventos mínimos y auditoría de ajustes manuales.
- Aprobación de QA, rollback probado y métricas sin PII. Las migraciones se aplican sólo en el entorno autorizado.

## Referencias del repositorio

- `docs/PLAN-ESCALAMIENTO-MODULAR.md`, secciones «Diseño detallado — motor de fidelización de clientes» y «Migración gradual desde sellos y tokens actuales».
- `docs/MAPA-USUARIOS-ROLES-Y-TENANTS.md`, contratos de roles, privacidad y alcance de tenant/sucursal.
- `supabase/migrations/20261213005152_local_agenda_reservas.sql`, eventos y agenda pública existentes.
- `supabase/migrations/20260912170000_customer_rewards_isolation.sql` y `supabase/migrations/20261222151713_enforce_branch_tenant_relationships.sql`, beneficios y restricciones tenant-aware.

## Cuenta del cliente y acceso con Google

### Decisión de identidad

La identidad Auth es distinta de `/auth`, que autentica personal y resuelve permisos POS. Una sola identidad Google puede iniciar sesión en varios restaurantes, pero no constituye una ficha global compartida de cliente. En cada contexto de restaurante, perfil, consentimientos, saldo e historial se resuelven por `sucursal_id`; sólo una configuración explícita del tenant puede hacer que un programa comparta saldo entre sucursales. La membresía Auth actualmente existente es tenant-wide y por sí sola no concede acceso a fichas POS.

La identidad autenticada se vincula a un perfil local únicamente mediante una acción explícita, con verificación reciente de posesión del teléfono/correo ya asociado y verificado en ese perfil (OTP por SMS o enlace de un solo uso). El registro actual por slug+teléfono no verifica posesión y la tarjeta pública usa sólo el teléfono: esos flujos no sirven para reclamar saldo ni historia. La interfaz muestra el local y datos enmascarados antes de confirmar el vínculo. Si no se completa la prueba, se crea un perfil nuevo en ese local sin importar sellos, compras ni premios históricos. La misma identidad Auth puede vincular perfiles diferentes en sucursales diferentes, sin trasladar historia.

Para el piloto, la relación opcional se modela directamente en `pos_clientes.auth_user_id`, con índice único parcial `(sucursal_id, auth_user_id)` y RPC server-side; esta forma permite que la misma identidad tenga fichas distintas por sucursal, pero sólo una por local. El UUID Auth autentica; no autoriza. No rellenar vínculos en lote desde email/teléfono ni permitir DML directo del navegador. El archivo pendiente `20261224045000_customer_branch_portal.sql` implementa esa forma, pero no está aplicado en RESTO-SAAS.

### Flujo del frontend

El portal se abre desde el contexto explícito del local —por ejemplo, la landing/slug de sucursal— y muestra su marca. El flujo tiene tres pasos: (a) continuar con Google o verificar teléfono/correo; (b) si hay ficha candidata en esa sucursal, pedir challenge y mostrar estado enmascarado sin enumerarla; (c) tras validar challenge, confirmar el vínculo y los consentimientos de esa sucursal, y consultar sólo esa ficha. Un usuario Google sin ficha vinculada ve una cuenta vacía local y puede registrarse sin apropiarse de historia. No existe lista global de restaurantes con saldos o actividad.

El botón Google sólo se habilita cuando el proveedor está configurado en Supabase Auth y la URL de retorno está allowlisted. El callback conserva el slug como contexto visual, retorna a ruta local fija (nunca a un `redirectTo` arbitrario) y el servidor vuelve a resolver y autorizar ese slug antes de leer la ficha. No mostrar saldo, historial o código de premio hasta que la RPC de vínculo y autorización responda. El portal cliente no se comparte con la pantalla de acceso de staff; al salir usa cierre de sesión local, no revoca por defecto sesiones de otros contextos. Carga, cancelación, proveedor sin configurar, OTP vencido, rate limit y conflicto de perfil tienen estados recuperables y mensajes que no enumeran clientes.

**Límites comprobados del piloto:** la migración pendiente habilita sólo `bdm-lounge`, no implementa configuración de programa compartido y revoca las RPC globales de membresía anteriores; no debe desplegarse ni repetirse como reparación sin revisar esos efectos. El link RPC comprueba email/phone confirmados y teléfono verificado por sucursal, pero no impone en SQL que el proveedor sea Google; su versión de consentimiento está fija como `cliente-portal-bdm-v1`. Además, perfiles legados con teléfonos formateados distintos pueden colisionar al normalizarse, y la búsqueda no rechaza de forma segura más de una coincidencia. El registro y la tarjeta pública por teléfono siguen existiendo sin prueba de control; no son métodos aceptables para reclamar historia o saldo. Antes de habilitar el piloto, resolver esos puntos, decidir cómo tratar números reciclados, habilitar retiro/reconsentimiento y probar denegación entre sucursales. El error adjunto `Unsupported provider: missing OAuth secret` se debe corregir en configuración Auth; el código no lo remedia.

## Vinculación de compras y fidelización

Hoy el checkout persiste el pago mediante `pos_checkout`, pero no guarda el `cliente_id` dentro de esa transacción. El hook de checkout registra una visita separada después del cobro, y la RPC legacy acepta importe/artículos del caller sin idempotency key. Por tanto, teléfono escrito en caja y visita posterior no son prueba suficiente de una compra elegible, y el flujo actual no ofrece una atribución durable reconciliable.

La primera versión atribuye una compra sólo si el operador selecciona y confirma el perfil UUID exacto de esta sucursal antes del pago, o si el cliente se identifica con sesión/challenge verificado en un flujo aprobado. En servidor, checkout valida que orden, actor, pago y perfil comparten `tenant_id` y `sucursal_id`, y almacena una relación opcional pago↔cliente tenant-aware en su misma transacción. Sin selección válida, se guarda `customer_id = null`; no hay fallback por coincidencia de teléfono/correo.

La compra pagada y `commerce.order.paid` se insertan en la misma transacción financiera/outbox, con pago/orden, alcance, moneda, importe elegible menor y clave estable derivada del pago; sin PII ni detalle de líneas. Primero el evento alimenta una inbox en modo sombra. El productor define con caja tratamiento de descuentos, propinas, pagos divididos, pagos parciales, anulación y devoluciones; la fidelización no recalcula totales desde el browser ni lee tablas privadas de caja. El ledger nuevo no sustituye visitas, `ecosistema_tokens`, descuentos y beneficios hasta conciliar explícitamente cada conversión.

La compra histórica sólo se puede adjuntar mediante un challenge que demuestre control de un identificador previamente verificado o evidencia de recibo con verificación de caja y alcance; no se hará barrido masivo que asigne compras por teléfono coincidente. Vincular cliente a una cuenta tampoco autoriza a transferir datos de otra sucursal/tenant.

## Stock por sucursal y consumo de comanda

La existencia y receta se mantienen separadas por sucursal: cada salida debe descontar únicamente insumos configurados para el mismo `tenant_id` y `sucursal_id` del ticket. No se replica ni se comparte stock de otra sucursal automáticamente. Si el producto no tiene receta o no hay insumo configurado, la política debe declararlo (sin descuento silencioso); el stock negativo requiere una decisión explícita del negocio.

La ruta actual publica `cocina.comanda_entregada` y el consumidor de navegador inserta movimiento y actualiza el stock en llamadas separadas usando una cantidad calculada desde estado cliente. El índice de movimiento reduce duplicados por ticket/insumo, pero una caída entre ambas escrituras o una carrera puede dejar movimiento sin balance o sobrescribir cantidades. No es todavía una deducción atómica.

La siguiente migración de inventario debe introducir una RPC idempotente que valide sesión, tenant/sucursal, ticket/orden y transición de estado; determine receta y cantidades en servidor; bloquee o use decremento condicional atómico; escriba movimientos y nueva existencia; y marque entrega dentro de la misma transacción. La clave única incluye origen de consumo y cada insumo, y reintentar el mismo evento devuelve el resultado original sin descontar otra vez. Ajustes manuales siguen un contrato idempotente/auditable aparte. No ejecutar DDL ni sustituir el consumidor actual hasta inspeccionar RLS, tabla, recetas, cantidades, contexto de actor y compatibilidad del KDS en QA autorizado.

## Mesas: garzón asignado e historial de atención

`restaurant_tables.waiter_id` representa la asignación activa y el pago conserva una instantánea del garzón; hoy no existe historial durable de transferencias. La escritura de asignación encontrada es un `UPDATE` directo desde servicio/UI, mientras la restricción de rol se expresa principalmente en la interfaz. La apertura puede guardar un snapshot de quien inicia el pedido, pero no equivale al historial de asignaciones del servicio.

Mantener `waiter_id` como estado vigente para el salón, pero cambiar la mutación a una RPC que derive actor/alcance, permita sólo capacidades aprobadas (admin/encargado según política), valide que el garzón destino esté activo y pertenezca a la misma sucursal/tenant, y registre un historial append-only con mesa, anterior/nuevo, actor, instante, motivo y clave idempotente. La asignación actual se actualiza y el evento de auditoría se inserta en la misma transacción.

Un historial paginado por mesa debe derivarse de snapshots de órdenes/pagos y eventos de asignación, con tenant/sucursal resueltos en servidor. Administrador/encargado ve la sucursal; garzón ve sólo las atenciones autorizadas por política. Archivar una mesa conserva tickets, pagos y auditoría: no borrar órdenes por cascada ni perder el código de mesa. La pantalla separa “garzón actualmente asignado” de “atenciones anteriores” y muestra las transferencias sin reescribir al autor histórico.

## Comandas por estación e impresoras

El catálogo ya distingue `menu_items.station` (`cocina`/`barra`), y el pedido comercial sigue siendo una sola orden. Los tickets KDS se agrupan parcialmente por estación y el panel admite roles de impresora `comanda_cocina` y `comanda_barra`. Se corrigió localmente el fallback de impresión para que una comanda sólo seleccione perfiles que declaren su rol; si no hay perfil de esa estación, no abre un diálogo ni envía el ticket a otra impresora. Esta corrección requiere pruebas y todavía no implica una impresión física verificada.

Brechas estructurales a resolver en una fase de cocina: congelar la estación en `order_lines` al crear la línea (un cambio futuro del catálogo no debe desviar una línea ya agregada); conservar el `order_line.id` dentro del ticket; y usar una clave estable de despacho por acción/estación para reintentar sin duplicar. El servidor debe insertar ticket(s) y marcar las mismas líneas como enviadas en una sola RPC transaccional/idempotente. Mantener una única orden y sus líneas canónicas: los tickets por estación son proyecciones de preparación, nunca subórdenes cobrables.

El estado de impresión distingue perfil inexistente, fallo de transporte y resultado incierto del bridge. Timeout no provoca reimpresión automática; reintento de papel es una acción explícita auditada. La impresión física puede no ser verificable por TCP y no debe presentarse como confirmación de entrega. `autoPrint` requiere integrarse explícitamente o retirarse del panel para no sugerir una acción que no gobierna el flujo.

## Orden de implementación y migraciones seguras

1. **Correcciones locales sin DDL:** cerrar la selección de impresora por rol y probar barra/cocina sin perfil coincidente; completar esta fase de código antes de separar UI.
2. **Reconocimiento de cliente en sombra:** verificar en QA el esquema/grants/RLS vivos; crear contrato de perfil→cuenta verificada y pantalla pública independiente de staff, sin mostrar información previa al challenge.
3. **Atribución de compra:** contrato con caja, columna/relación nullable tenant-aware pago-cliente, validación servidor y evento durable en outbox dentro del checkout; probar idempotencia/void/refund y observar primero en sombra.
4. **Inventario atómico por entrega:** RPC server-side con una sola transacción movimiento+existencia+entrega, política de stock negativo y reconciliación del estado anterior.
5. **Historial/transferencia de garzón:** RPC autorizada y append-only con pruebas de scope/rol; asegurar retención al archivar mesa.
6. **Ledger persistente, canje y concursos:** sólo después de paridad sombra; concursos mantienen inscripción/adjudicación independientes del consentimiento y del ledger.

Antes de crear cualquier migración, consultar en el proyecto QA autorizado `pg_proc` (firma, propietario, `SECURITY DEFINER`, `search_path`, grants), `pg_policies`, `relrowsecurity`, constraints/índices, triggers y huérfanos; reproducir las RPC sobre schema de prueba y validar rollback. No aplicar cambios en producción como sustituto de staging. La migración debe ser aditiva cuando sea viable, conservar compatibilidad con versiones publicadas, incluir pruebas negativas cross-tenant/sucursal y evitar abrir DML directo. Identificar ref de proyecto no demuestra que exista staging ni reemplaza la revisión de esquema.
