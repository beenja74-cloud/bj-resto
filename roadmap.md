# Roadmap BJresto · SaaS multi-tenant

## Agenda y reservas por local · diciembre de 2026

- [ ] Añadir gestión de eventos, promociones, DJs y comidas con flyer y publicación por local.
- [ ] Mostrar la misma agenda desde la landing y la carta sin perder el pedido ni la mesa del QR.
- [ ] Recibir solicitudes de reserva pendientes y permitir confirmación o rechazo desde el portal.
- [ ] Verificar validación, aislamiento y recorrido público; activar persistencia real requiere acceso SQL administrativo a la base externa.

## Plataforma multi-tenant, eventos y conectores · próximas iteraciones

**Estado:** planificado; esta actualización no implementa migraciones, servicios ni credenciales externas. La arquitectura objetivo es horizontal, ligera y granular: dominios con límites claros, despliegue independiente, propiedad explícita de datos y contratos versionados. El monorepo puede mantenerse como formato de código, sin acoplar ciclos de despliegue.

### Base de datos y aislamiento

- [ ] Antes de diseñar DDL, inventariar y reutilizar el modelo canónico existente: `saas_restaurantes` → `saas_sucursales`, `tenant_id`, `sucursal_id`, RLS, claves foráneas compuestas, clientes, recompensas, reservas y `pos_command_outbox`. No crear un segundo modelo de tenants, clientes o fidelización si ya existe uno equivalente.
- [ ] Registrar un ADR de límites de servicio y propiedad de datos. Definir qué servicio es dueño de cada tabla/API, cómo se despliega y cómo se migra desde el runtime actual; mantener contratos explícitos y prohibir escrituras cruzadas entre servicios.
- [ ] Diseñar, antes de implementar, las entidades tenant-scoped necesarias para eventos, inscripciones, asistencias, perfil y consentimientos de cliente, cuenta/reglas de fidelización, libro append-only de puntos, recompensas y canjes. Reutilizar o extender las tablas actuales cuando correspondan.
- [ ] En todo nuevo dato de negocio, exigir `tenant_id`; exigir `sucursal_id` cuando el dato pertenece a un local. Permitir `sucursal_id` nulo sólo para información realmente compartida por el Tenant. Definir FK compuestas contra la relación sucursal/tenant, RLS, triggers de derivación/validación, índices tenant-first y pruebas negativas cross-tenant.
- [ ] Mantener identidades e historiales de clientes separados por tenant. No fusionar compras, reservas ni puntos entre restaurantes por coincidencia de email, teléfono o nombre. Documentar propósito, consentimiento, retención, exportación y eliminación antes de almacenar nuevos datos personales.

### Modelo lógico a validar en ADR

Los nombres siguientes describen responsabilidades y no son instrucciones para crear tablas a ciegas. En la próxima iteración, verificar el esquema vigente y mapear cada entidad a una tabla existente o a una migración nueva.

- **Eventos:** `events` guarda `id`, `tenant_id`, `sucursal_id` opcional, slug público, estado, título/contenido, zona horaria, fechas y CTA. `event_registrations` guarda inscripción, cliente opcional, estado y clave idempotente. `event_attendance` guarda check-in verificado, fuente, actor y hora; una misma inscripción no genera asistencias duplicadas.
- **Clientes:** perfil y consentimiento quedan dentro del Tenant. Separar identidad/contacto verificado de inscripciones, compras y actividad; cada consentimiento conserva propósito, canal, fuente, versión del texto y fechas. No crear una identidad global que comparta datos entre restaurantes.
- **Fidelización:** `loyalty_accounts` relaciona Tenant/cliente/programa; `loyalty_rules` conserva regla y versión aplicada; `loyalty_ledger` es append-only y registra delta, origen, regla y clave idempotente. Recompensas y canjes deben conservar estado, vigencia y referencia al movimiento; el saldo visible se deriva o se mantiene como proyección reconciliable.
- **Relaciones:** usar claves compuestas tenant-aware para evento/inscripción/asistencia/cliente/cuenta/canje y para `sucursal_id`/`tenant_id`. Probar aislamiento también en lecturas públicas, workers, exports, cachés y reportes.

### Contrato de eventos y outbox

- **Definición documental completada (no runtime):** el contrato transitorio de `pos_cliente_canjear(uuid,text)` y el envelope v1 `commerce.order.paid` están en `docs/PLAN-ESCALAMIENTO-MODULAR.md`. Continúan pendientes la inspección del RPC vivo en QA; corregir el lookup global de `payments.idempotency_key` y rechazar colisiones cross-scope/payload distinto; la asociación durable cliente-pago-consentimiento y el contexto offline; el enqueue atómico en checkout; y un consumidor con inbox idempotente. La base monetaria v1 excluye propina y descuenta descuentos, por lo que no equivale al acumulado legado.
- [ ] Evolucionar el outbox duradero ya existente (`pos_command_outbox`, RPC `pos_outbox_*` y worker) en vez de crear una segunda cola sin necesidad. Revisar consumidores, grants, RLS, leases e idempotencia antes de proponer cambios compatibles.
- [ ] Definir un envelope versionado con `event_id`, `event_type`, `schema_version`, `occurred_at`, `tenant_id`, `sucursal_id` cuando aplique, `aggregate_type/id`, `idempotency_key`, `correlation_id`, `causation_id` y `payload` mínimo sin PII ni secretos.
- [ ] Asegurar escritura atómica de negocio + outbox. Definir entrega al menos una vez, `inbox`/deduplicación por consumidor, reintentos con backoff, DLQ/replay seguro y compatibilidad de versiones. Usar un broker externo sólo tras documentar el contrato de transporte y operación; el outbox actual no debe confundirse con la cola offline del navegador.
- [ ] Publicar contratos para `event.published`, `event.registration_created`, `attendance.confirmed`, `purchase.recorded/reversed`, `loyalty.points_awarded/reversed` y `loyalty.reward_redeemed`. Fidelización consume compra/asistencia verificadas; reintentar un evento no duplica puntos.

### Adaptador Meta/Instagram

- [ ] Después de aprobar tenancy, secretos y contratos, diseñar un adaptador de proveedor independiente del dominio de eventos. Modelo lógico: `integration_connections` (`tenant_id`, `sucursal_id` opcional, provider, external account ID, scopes, status, quién conectó, fechas de conexión/sync/expiración y `token_secret_ref`); `social_assets` (`tenant_id`, connection ID, external media ID, tipo, permalink, metadatos permitidos, fecha de publicación/expiración y estado de sync); `event_social_links` (`tenant_id`, event ID, asset ID opcional, URL externa, tipo de vínculo y creador). La clave única del activo se define por conexión + ID externo.
- [ ] Usar OAuth y APIs oficiales con scopes mínimos, revocación/desconexión, manejo de expiración y límites de tasa. Nunca persistir tokens en texto plano ni enviarlos al navegador, outbox o logs.
- [ ] Conservar imágenes permanentes en almacenamiento controlado por BJresto; usar Instagram como referencia o fuente autorizada de metadatos. No guardar URLs de medios temporales como única imagen de Landing. Tratar Stories como temporales con fallback de imagen propia y enlace externo. No hacer scraping ni dejar una Landing permanente dependiendo de una Story.
- [ ] Mantener creación y optimización de anuncios Meta/Google fuera de esta épica; requieren backlog, permisos, consentimiento y autorización comercial separados.

### Orden y gates del backlog

1. ADR de servicios desplegables, propiedad de datos, onboarding de Tenant/local y contratos.
2. Diseño/migraciones de datos de eventos, clientes y fidelización; pruebas RLS y cross-tenant.
3. Contrato de eventos versionado y evolución compatible del outbox existente; pruebas de fallos, deduplicación y replay.
4. Flujo vertical de evento → inscripción → asistencia verificada/compra → libro de puntos → portal del cliente.
5. Adaptador Meta/Instagram y vinculación de publicaciones bajo autorización, con mocks y estado de conexión visible.

**Gate de salida:** incorporar un Tenant/local estándar sin código condicional por marca; probar que Tenant A no puede leer ni mutar datos de B; demostrar atomicidad del outbox e idempotencia de consumidores; demostrar que la Landing funciona aunque Meta esté caído o una Story haya expirado. Consultar [`docs/ARQUITECTURA-SAAS.md`](docs/ARQUITECTURA-SAAS.md), [`docs/MAPA-USUARIOS-ROLES-Y-TENANTS.md`](docs/MAPA-USUARIOS-ROLES-Y-TENANTS.md), [`docs/PLAN-ESCALAMIENTO-MODULAR.md`](docs/PLAN-ESCALAMIENTO-MODULAR.md) y `AGENTS.md` antes de iniciar la implementación.

## Registro en Google · diciembre de 2026

- [x] Incorporar el archivo HTML y la etiqueta de verificación suministrados; corregir el mapa y su referencia al dominio publicado.
- [ ] Publicar y comprobar la verificación en el dominio público.
- [ ] Completar verificación y envío del sitemap en Search Console: la conexión de Google fue rechazada; requiere acción del propietario.

## Imágenes de la presentación · diciembre de 2026

- [x] Añadir fotografías coherentes a la portada y secciones, conservando la simulación; siete secciones y acceso a demo verificados en computador/celular, sin fotos rotas ni desbordes horizontales.
- [x] Incluir el logo original de BJ Servicios Informáticos SpA como empresa creadora en portada y cierre de la presentación, separado de la marca BJresto.

## Instalación y contingencia · diciembre de 2026

- [ ] Corregir generación y registro seguro del modo offline; iconos y botón de instalación en el acceso.
- [ ] Preparar impresión LAN mediante puente HTTPS local con destinos permitidos, límites y prueba sin impresora física; mantener USB, Bluetooth e impresión del sistema según compatibilidad.
- [ ] Verificar recuperación sin red en la app publicada: requiere publicar y preparar previamente el equipo.
- [ ] Verificar impresión física por WiFi: pendiente modelo de ticketera, equipo de caja y certificado local confiable.

## Accesos claros · diciembre de 2026

- [ ] Selector visible del local en el portal del jefe, con asignaciones revalidadas, bloqueo por pedidos pendientes y recarga aislada; verificar pruebas y navegador.

- [x] Separar la entrada del personal y del jefe, con enlace y QR del personal por local.
- [x] Resolver destinos por perfil y asignaciones verificadas; recuperar sesiones sin enviar a la carta.
- [x] Mostrar identidad y permitir cambio de persona/local conservando operaciones pendientes.
- [x] Verificar accesos públicos en computador y celular, y sesión real del personal → mesas → cambiar persona sin modificar pedidos ni caja.
- [ ] Verificar el cambio entre locales con una cuenta de jefe asignada a varios locales: falta una cuenta de ese perfil; la cuenta disponible es del equipo general.
- [x] Conservar local y pantalla solicitada al volver a elegir un acceso y al retomar una sesión; 23 pruebas aprobadas, vuelta entre accesos en computador/celular y continuación con personal real al URL de caja verificados (servicio pausado impide operar; sesión de prueba cerrada).

## Auditoría de rutas · noviembre de 2026

- [x] Comprobar disponibilidad y corregir consultas repetidas de mantenimiento y recuperación de conexión; pruebas de deduplicación y recuperación aprobadas.
- [ ] Aplicar y verificar migraciones externas: bloqueado por falta de conexión administrativa SQL o acceso de gestión al proyecto externo; la clave pública no permite migraciones.

- [x] Auditar rutas públicas, accesos directos y destinos inválidos sin modificar datos externos.
- [x] Añadir salidas desde recuperación de contraseña y recuperación desde una mesa no encontrada; distinguir carga de datos de enlace inválido.
- [x] Evitar que los enlaces públicos hereden el local anterior; verificado carta → local → inicio y cambio entre locales con enlaces compartidos, preservando el turno guardado; 3 pruebas aprobadas.
- [ ] Verificar pedidos, cobros, permisos y cierre de caja con una sesión autorizada: bloqueado por acceso externo no administrado y falta de entorno de prueba autenticado.

- [x] Resolver estilos y marca en el servidor antes del HTML; evitar sobrescrituras durante el arranque y verificar primera carga y recarga (HTML con estilos definitivos, caché antigua ignorada, Playwright sin errores y 6 pruebas aprobadas).

**Actualizado:** 25 de septiembre de 2026  
**Estado:** **NO-GO para producción**. La branch pagada se difiere hasta obtener el primer cliente real; la migración nueva de RUT+PIN no está aplicada y los E2E remotos no se ejecutaron.

BJresto opera como un SaaS multi-tenant y multi-sucursal. La autoridad transaccional es PostgreSQL/Supabase; la sucursal, el rol, la sesión POS y la caja deben derivarse y validarse server-side. El frontend no es una frontera de seguridad.

## 1. Arquitectura vigente

- `supabase/migrations/` es la única historia incremental ejecutable.
- `src/` contiene la aplicación vigente de POS, SaaS, cocina, caja, finanzas, branding, trial y autoservicio.
- `supabase/seeds/demo/branches/` contiene únicamente fixtures ficticios para staging.
- `ARCHIVO/`, `supabase/legacy/` y `sql/archive/` son sólo material histórico.
- `scripts/` contiene validadores y E2E reproducibles; los diagnósticos one-off viven en `scripts/archive/`.
- Los artefactos `.output/`, `dist/` y `.wrangler/` se generan localmente y no forman parte de la fuente.

## 2. Completado

### Seguridad y tenancy

- [x] Aislamiento por `sucursal_id` en pedidos, líneas, pagos, caja, carta y operación.
- [x] RLS, funciones protegidas, `SECURITY DEFINER`, `search_path` seguro y triggers de integridad.
- [x] Separación de superadmin, dueño, encargado, garzón y cocina.
- [x] Restricción de propinas: el garzón sólo ve las propias y la propina requiere atribución válida.
- [x] Demo/trial manual: la solicitud queda pendiente; no crea credenciales desde el navegador.
- [x] Branding compartido en páginas públicas y rutas del SaaS.

### Operación financiera

- [x] Cobros por efectivo, tarjeta, transferencia y pagos segmentados.
- [x] Apertura, movimientos, arqueo y cierre idempotente por sucursal.
- [x] Asignación de propina al garzón de la mesa/pedido.
- [x] E2E de El Ruka con dos garzones, encargado, cuatro mesas QA y cuatro métodos/variantes de cobro.
- [x] E2E reversible de solicitud de trial y validaciones de privacidad/anti-bot.
- [x] Tests, verificadores y build locales aprobados el 12-09-2026.

### Idempotencia y escala

- [x] Precios server-side y alta de líneas mediante RPC.
- [x] Idempotencia por sucursal para pedidos, líneas, movimientos y caja.
- [x] Outbox con leases, reintentos, estados terminales y payload sanitizado.
- [x] Worker de outbox implementado y contrato local validado.
- [x] Locks distribuidos, reconciliación y expiración de demos/accesos.

## 3. Deuda técnica retirada en esta refactorización

- [x] SQL suelto movido a `sql/archive/20260912-loose-sql/`.
- [x] Diagnósticos y pruebas remotas one-off movidos a `scripts/archive/20260912-one-off-qa/`.
- [x] Artefactos de compilación `.output/`, `dist/` y `.wrangler/` eliminados; se regeneran mediante build/deploy.
- [x] Índices de scripts y SQL agregados para impedir que el material archivado se use como instalación vigente.
- [x] Migraciones históricas preservadas sin renombrar, reordenar ni editar.
- [x] Corrección nueva de vuelto en pagos segmentados aplicada como `20260912092020_fix_split_payment_change.sql` al proyecto Supabase real.

## 4. Próximo ciclo: staging protegido

### 4.0 Decisiones operativas para las próximas iteraciones

- **Clientes iniciales:** durante la validación comercial se trabajará con los primeros 10 clientes reales en el entorno controlado de preview conectado a Git. No se debe pedir nuevamente esta decisión al agente: es la ruta comercial acordada para validar el producto antes de contratar infraestructura definitiva.
- **Hosting:** mientras se valida el producto, usar el despliegue de preview conectado a Git. Después de conseguir los primeros clientes y validar la operación, contratar el hosting definitivo y promover el artefacto de producción.
- **Supabase:** no crear una branch pagada todavía. Cuando exista el primer ingreso/compromiso comercial, contratar el plan superior de Supabase, crear una branch aislada de staging, reconciliar migraciones, probar backup/restore y recién entonces separar staging de producción.
- **Build para hosting tradicional:** el build debe producir assets con nombres estables y legibles, sin hashes en los nombres (`assets/[name].js`, `assets/[name].css`, etc.). La invalidación se hará mediante deploy versionado, cabeceras y purga de CDN; no volver a cambiar esta decisión sin comparar el hosting objetivo.
- **Datos manuales persistentes:** se dejó en RESTO-SAAS una fixture editable con 10 restaurantes, 10 sucursales, 10 dueños, 40 garzones, 200 productos y 60 mesas. Sus credenciales POS están documentadas fuera de las migraciones y deben tratarse como datos QA/manuales, no como usuarios productivos.
- **Pruebas de escala:** la carga de 100 pedidos concurrentes pasó 100/100 sin errores, pero elevó el P95 a ~2,6 s. Antes del primer go-live se debe repetir en staging con métricas de Postgres, pgbouncer, CPU, locks, tiempos de RPC y una prueba soak de varias horas.
- **Regla para el agente:** no volver a preguntar si se debe crear branch pagada, contratar hosting definitivo o activar producción; seguir este roadmap y pedir confirmación sólo cuando haya un costo, una migración destructiva o una publicación irreversible concreta.

### Decisión de financiación: branch y base de datos pagada

- [ ] **Posponer la creación de una branch pagada de Supabase hasta obtener el compromiso comercial y el primer pago acordado de un cliente real.** Así se evita asumir ese costo antes de contar con ingresos del SaaS.
- [ ] Antes de activar el servicio, destinar esos fondos a contratar el plan de base de datos apropiado para producción y habilitar respaldos/restauración y el entorno aislado de staging/branch.
- [ ] Tratar el primer pago como financiación de la preparación, **no como autorización automática de go-live**. Hasta completar los gates de producción, no procesar datos operativos reales ni transacciones; mantener la activación del servicio en espera.
- [ ] Antes de pasar a producción: confirmar plan y límites; crear el entorno aislado; reconciliar el historial de migraciones contra la base OG1; ensayar backup y restore; aplicar cambios en staging; y aprobar pruebas de seguridad, aislamiento tenant/sucursal, pagos, operación y rollback.
- [ ] Hasta entonces, usar pruebas locales y datos sintéticos. No usar la base de producción como staging ni considerar una branch de desarrollo como respaldo de los datos productivos.

### Preparación y validación técnica

1. Confirmar la base externa y su identidad antes de ejecutar SQL; no asumir que el proyecto conectado al MCP es el destino.
2. Reconciliar el historial remoto con `supabase/migrations/`; investigar las versiones remotas sin archivo local y las migraciones locales sin correspondencia antes de marcar o aplicar cualquier versión.
3. Aplicar `supabase/migrations/20260926000500_staff_rut_branch_login.sql` sólo en un entorno aislado con las dependencias correctas; validar Vault, grants, RLS y HMAC.
4. Ejecutar dos sesiones autenticadas de sucursales distintas intentando leer y modificar IDs cruzados.
5. Ejecutar doble clic y cobro concurrente en dos dispositivos.
6. Probar cliente recurrente con cliente anónimo/registrado, pedidos automáticos, cocina, garzones, cobro y caja.
7. Probar mesas autoservicio con y sin cobro previo según la regla de la sucursal.
8. Confirmar manualmente una demo de siete días desde `/equipo` en staging.
9. Probar PWA, móvil, recuperación offline y reconciliación después de mala conectividad.
10. Restaurar backup en un proyecto temporal y comparar conteos, relaciones, RLS y funciones.
11. Desplegar el worker con webhook sólo si existe una necesidad externa real.
12. Autorizar go-live únicamente después de documentar el resultado de estos gates y un plan de rollback.

## 5. Segundo ciclo: endurecimiento empresarial

- Añadir `request_id`, `event_id`, `sucursal_id`, métricas y eventos muertos a la observabilidad.
- Revisar MFA, recuperación, contraseñas filtradas y sesiones por rol.
- Formalizar compatibilidad hacia atrás, despliegue gradual y rollback.
- Completar estados idempotentes de impresión y reemplazo de dispositivos.
- Medir consultas financieras antes de optimizar índices o materializar reportes.
- Separar formalmente la política de propina por sucursal: opcional, fija o distribuida, con auditoría.

## 6. Criterio de eliminación definitiva del legado

Un lote archivado sólo se elimina cuando una búsqueda de referencias confirma que no aparece en `package.json`, CI, schedulers, documentación operativa ni procedimientos de despliegue; cuando los resultados de QA relevantes están guardados como reporte; y cuando existe una sustitución canónica. La eliminación definitiva se hará en una entrega separada, con revisión del diff y build completo.

## 7. Comandos de verificación

```sh
pnpm test
pnpm check
pnpm build
node scripts/verify-supabase-layout.mjs
node scripts/verify-qa-regressions.mjs
node scripts/verify-phase3-contract.mjs
node scripts/verify-scale-contract.mjs
node scripts/verify-outbox-worker.mjs
node scripts/test-multi-restaurant-flow.mjs
```

## 8. Estado arquitectónico: SaaS horizontal

BJresto es un **SaaS escalable horizontalmente y autosostenible**. Las réplicas de frontend/API son stateless; PostgreSQL/Supabase concentra el estado durable, RLS, auditoría, sesiones, idempotencia y reconciliación.

La cola offline/outbox debe conservar aislamiento completo por `tenant_id` y `sucursal_id`. Cada mensaje requiere contexto verificable, clave idempotente, lease, reintentos limitados, estado terminal y cuarentena. Los workers deben tomar locks por sucursal, rechazar payloads con tenant inconsistente y no exponer tablas internas mediante PostgREST.

## 9. Addon comercial de cartas personalizadas

- [x] Tabla `carta_customizaciones` aislada por sucursal/tenant.
- [x] RPC DevTeam para consultar, guardar y restablecer personalizaciones.
- [x] Presets Editorial, Minimal, Festiva y Neón.
- [x] Layouts Clásico, Tarjetas, Story y Compacto.
- [x] Secciones destacadas, portada, título, subtítulo, precios, alérgenos, radio y color.
- [x] Gating por `saas_panel.dia_pagado` y `activa`.
- [x] Fallback automático al tema predeterminado cuando el día/plan no está vigente.
- [x] E2E reversible de guardado, lectura administrativa, fallback y bloqueo de tabla directa.
- [ ] Definir catálogo comercial, precio, facturación y proveedor de cobro antes de activar cobro automático.
- [ ] Añadir previsualización visual completa por sucursal y publicación versionada con rollback.

## 10. Experiencia de carga y QA de interfaz

- [x] Carta pública sin datos genéricos durante carga: sólo fondo hasta resolver tema y catálogo.
- [x] Refresco de tema vuelve a shell vacío para evitar mostrar datos obsoletos durante la sincronización.
- [x] Microinteracciones táctiles, foco visible y respeto de `prefers-reduced-motion`.
- [x] CRUD reversible de producto y personal QA.
- [x] E2E de autoservicio con mesa automática y mesa atendida por garzón, con restauración final.
- [ ] Completar recorrido visual automatizado de cada ruta con browser conectado y fixtures de staging.

## 11. Proveedores y compras de inventario

- [x] Proveedores aislados por `tenant_id` derivado de `saas_sucursales.restaurante_id` y `sucursal_id`.
- [x] El mismo proveedor comercial puede existir en varios restaurantes sin compartir registros ni cambios.
- [x] Contacto, identificación tributaria, despacho, condiciones de pago, notas y estado activo.
- [x] Compras por proveedor e insumo con factura/orden y totales.
- [x] Recepción de entregas con incremento transaccional de stock y movimiento auditable.
- [x] RLS y RPC por sucursal, incluyendo sesiones POS y rol DevTeam sin tocar sus credenciales.
- [x] E2E reversible de proveedor, compra, entrega, aislamiento, stock y limpieza.
- [ ] Añadir recepción parcial, diferencias contra factura y conciliación de precios históricos.

## 12. Monitoreo de seguridad DevTeam

- [x] Alertas sanitizadas para ráfagas de rechazos de PIN, con umbral, deduplicación y severidad.
- [x] Panel `/equipo` restringido a `superadmin` para reconocer, resolver o descartar alertas.
- [x] Contrato interno para eventos `rls_anomaly`, `unauthorized_access` y `worker_security_error` mediante emisor seguro.
- [x] Sin persistencia de IP, PIN, tokens, correos ni payloads funcionales; evidencia E2E reversible en `supabase/SECURITY-ALERTS.md`.
- [ ] Conectar el worker de logs de plataforma/Supabase para emitir automáticamente eventos RLS denegados observados fuera del navegador.

## 13. Actualización de deuda histórica — 25 de septiembre de 2026

- [x] Guardas de sesión y sucursal en RPC críticos de autoservicio.
- [x] Consolidación de políticas RLS permisivas; verificación `rls_multiple_groups = 0`.
- [x] Revocación de ejecución de helpers internos no usados directamente por el cliente.
- [x] Eliminación de índices duplicados exactos; verificación `duplicate_groups = 0`.
- [ ] Clasificación de las funciones SECURITY DEFINER que deben seguir siendo públicas por contrato.
- [ ] Pruebas E2E cross-tenant/cross-branch, pagos, offline, backups/restore y staging.
- [ ] Revisión basada en planes de consulta para índices marcados como no usados.

## 14. Ingreso de personal RUT → local → PIN — 25 de septiembre de 2026

- [x] Alta y asignación de RUT validado por dígito verificador desde las vistas de administración.
- [x] Localización automática si el RUT pertenece a un solo local; selector cuando está asignado a más de uno.
- [x] PIN de 6–8 dígitos obligatorio además de RUT y sucursal para abrir una sesión POS.
- [x] RUT se persiste sólo como HMAC-SHA-256 con secreto de Supabase Vault; los listados sólo devuelven el indicador `rut_configurado`.
- [x] Rate limit de localización por IP/dispositivo y purga de esos metadatos después de 30 días.
- [x] Pruebas locales: normalización/validación RUT, contratos estáticos de migración, fixture sintética multi-local, build/typecheck/lint, **171 tests Vitest en 27 archivos + 6 tests Node del guard**; escaneo de secretos aprobado.
- [x] Todos los scripts E2E/QA/seeds/limpiezas remotos protegidos con validación de destino HTTPS, ref explícito de staging y bloqueo de RESTO-SAAS.
- [x] Scripts E2E del producto adaptados a recibir RUTs de fixture exclusivamente desde el entorno seguro, sin imprimirlos.
- [ ] Confirmar un proyecto de staging aislado y aplicar `supabase/migrations/20260926000500_staff_rut_branch_login.sql` allí. La única instancia Supabase accesible se llama `RESTO-SAAS` y no tiene branches.
- [ ] Asignar RUTs QA ficticios a los perfiles de prueba existentes desde administración.
- [ ] Probar login/RLS real y ejecutar E2E de jornada/pagos/cierre sobre fixtures aisladas; revisar y limpiar los datos generados.

**Riesgo/decisión de go-live:** hasta completar los tres gates pendientes, no cambiar el estado a listo para producción. No migrar ni inferir RUT reales; las credenciales/cuentas DevTeam quedan intactas.
