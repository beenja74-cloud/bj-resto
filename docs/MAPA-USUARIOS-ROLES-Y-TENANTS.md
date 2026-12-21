# BJresto — arquitectura canónica de usuarios, roles, tenants y sucursales

Este documento es la referencia obligatoria para cualquier agente que modifique autenticación, autorización, clientes, restaurantes, sucursales, carta, pedidos, reservas, caja, inventario o funciones públicas. Describe el patrón existente de BJresto; no crea un sistema paralelo.

> **Regla absoluta:** BJresto es un SaaS multi-tenant. BDM Lounge es un cliente/tenant, no una instancia global ni una sucursal compartida. Un tenant nunca puede ver, leer, escribir ni inferir los datos de otro tenant. Toda operación debe resolver un `restaurante_id`/`tenant_id` y una `sucursal_id` concretos antes de consultar o escribir.

## 1. Modelo estructural

```mermaid
flowchart TD
  SaaS[Plataforma BJresto]
  SaaS --> T1[Tenant: Restaurante A]
  SaaS --> T2[Tenant: BDM Lounge]
  SaaS --> T3[Tenant: Restaurante C]

  T2 --> S1[Sucursal BDM 1]
  T2 --> S2[Sucursal BDM 2]
  T2 --> D[Datos del tenant]
  D --> C[Carta y branding]
  D --> CL[Clientes y beneficios]
  D --> R[Reservas y agenda]
  D --> O[Pedidos y autoservicio]
  D --> F[Caja, pagos e inventario]
  D --> ST[Personal operativo]

  ST --> A[admin]
  ST --> E[encargado]
  ST --> G[garzon]
  ST --> K[cocina]

  Public[Ruta pública / QR / enlace de sucursal]
  Public --> S1
  Public --> S2
```

La relación empresarial canónica es `saas_restaurantes → saas_sucursales`, mediante `saas_sucursales.restaurante_id`. Las tablas operativas importantes mantienen `sucursal_id` y `tenant_id`; triggers, claves foráneas y RLS impiden que una sucursal se relacione con el tenant equivocado.

Hay dos alcances que deben conservarse separados:

1. **Tenant:** el restaurante/cliente empresarial. Determina quién es dueño de los datos.
2. **Sucursal:** el local concreto donde ocurre una operación. Determina el alcance operativo diario.

Un usuario puede tener varias sucursales del mismo tenant, pero eso no le concede acceso a otro tenant. Un cliente final puede visitar varios restaurantes, pero sus registros, pedidos, reservas y beneficios no se fusionan entre ellos por correo, teléfono o nombre.

## 2. Dos planos de identidad que nunca deben mezclarse

### 2.1 Plano de plataforma SaaS

| Rol          | Persona                                     | Alcance                                                                   | Función canónica                                     |
| ------------ | ------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------- |
| `superadmin` | Equipo autorizado de BJresto                | Plataforma global y soporte autorizado sobre cualquier tenant             | `saas_mi_rol()`, `saas_es_superadmin()`              |
| `dueno`      | Cliente dueño/administrador del restaurante | Su tenant y sucursales asignadas                                          | `saas_mi_rol()`, `saas_puede_administrar_sucursal()` |
| `operador`   | Operación/soporte del SaaS                  | Sólo el alcance entregado por funciones específicas; no asumir globalidad | Funciones canónicas y RLS de cada operación          |

### 2.2 Plano operativo de sucursal

| Rol         | Persona                         | Alcance efectivo                                                                   | Entrada                                 |
| ----------- | ------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------- |
| `admin`     | Jefe/admin operativo del tenant | Sucursal seleccionada y, según función, sucursales administrables del mismo tenant | Correo y contraseña o sesión autorizada |
| `encargado` | Encargado de turno              | Una sucursal y turno resuelto                                                      | RUT + PIN                               |
| `garzon`    | Atención de mesas               | Una sucursal, con operaciones propias según capacidad                              | RUT + PIN                               |
| `cocina`    | Preparación/despacho            | Una sucursal; cocina y lecturas autorizadas                                        | RUT + PIN                               |

`admin` de POS **no** significa `superadmin`. El superadmin puede recibir en la interfaz una sesión operativa `kind: "admin"`, `role: "admin"`, conservando `platformRole: "superadmin"`; esto permite trabajar una sucursal sin perder la identidad global. La base de datos sigue decidiendo si cada operación está autorizada.

## 3. Flujo de autenticación y selección de contexto

### 3.1 Cuenta de plataforma o dueño por correo

1. La persona entra por `/auth`.
2. Supabase Auth valida correo y contraseña mediante `signInWithPassword()`.
3. El cliente revalida el token con `getUser()`. Un `getSession()` local nunca es suficiente para autorizar.
4. `saas_mi_rol()` determina el rol de plataforma.
5. Si devuelve `superadmin`, la persona puede ir a `/equipo` o seleccionar una sucursal para trabajar.
6. Si es un dueño/admin de tenant, `accountLocals()` devuelve sólo sus sucursales autorizadas. Si hay varias, debe elegir una.
7. La sucursal elegida se escribe explícitamente en la URL/contexto antes de resolver la sesión operativa. La URL puede orientar, pero no autoriza por sí sola.
8. `saas_puede_administrar_sucursal(sucursal_id)` y las políticas RLS son la autoridad real.
9. `entryDestination()` sólo decide la navegación visual posterior; nunca concede permisos.

Si el enlace solicita una sucursal que no pertenece a la cuenta, el flujo debe rechazarla y pedir elegir una sucursal autorizada. No se debe conservar una sucursal anterior del navegador como fallback.

### 3.2 Personal por RUT y PIN

1. La persona entra por `/ingreso`.
2. `staff_rut_localizar(p_rut)` localiza sucursales asociadas a un trabajador activo. El navegador no valida el RUT ni decide el tenant.
3. Si hay más de una sucursal autorizada, la persona elige una; el hint de la URL sólo sirve para preseleccionar una coincidencia válida.
4. `staff_login(p_rut, p_pin, p_sucursal_slug)` valida en PostgreSQL RUT, PIN, estado, intentos, bloqueo, sucursal, tenant y expiración.
5. La RPC devuelve un token de turno y la sucursal realmente resuelta. El token se guarda junto con el contexto verificado.
6. Las operaciones posteriores usan el token y la sucursal del turno. `pos_actor()`, `pos_actor_sucursal()` y `pos_api_contexto()` vuelven a comprobar ese vínculo.
7. Si el slug de la URL o el header no coincide con la sucursal autorizada del turno, la operación se rechaza. Nunca se cambia el turno sólo porque el navegador envíe otro slug.

El RUT sirve para localizar; el PIN abre el turno. Un RUT solo nunca es autenticación.

### 3.3 Sesión de emergencia sin conexión

Sólo existe para continuidad operativa cuando no hay conexión y el equipo tiene configurado el PIN maestro. Es temporal, queda auditada y no reemplaza la autorización normal. Al volver la conectividad, se cierra y el personal debe ingresar con su PIN real para reconciliar el turno.

### 3.4 Cierre de sesión

El cierre revoca el turno en servidor cuando es posible, elimina el token local, limpia la sesión de emergencia, borra cachés y cierra la sesión de Supabase. No se debe reutilizar un token de otra sucursal o de un turno anterior.

## 4. Regla especial del superadmin: global para seleccionar, local para escribir

El superadmin tiene alcance de plataforma sobre todos los tenants para las funciones globales autorizadas. Ese alcance **no** significa que una operación iniciada dentro de BDM pueda escribir en otro restaurante.

La regla es:

> **El superadmin puede entrar a cualquier tenant/sucursal autorizado por la plataforma; una vez dentro de un área de trabajo, cada lectura y escritura operativa queda anclada exclusivamente al tenant y sucursal seleccionados.**

En términos prácticos:

- Seleccionar `bdm-lounge` fija el contexto de trabajo en esa sucursal.
- `x-pos-sucursal`, `localStorage` y la URL sólo transportan una selección; no son autoridad.
- PostgreSQL valida el slug contra `saas_sucursales`, determina el `sucursal_id` real y su `restaurante_id`.
- Los triggers completan o rechazan `tenant_id` según la sucursal.
- Las claves foráneas compuestas y RLS bloquean relaciones cruzadas.
- Cambiar de sucursal requiere un cambio explícito de contexto; no se debe conservar una operación pendiente de un local y enviarla a otro.
- Las funciones globales de soporte deben ser separadas, explícitas, auditadas y no deben reutilizar silenciosamente endpoints operativos.

## 5. Dueño/admin del tenant

El dueño administra únicamente su restaurante y las sucursales asignadas dentro de ese restaurante. Puede, según el plan y las funciones vigentes:

- gestionar personal y asignaciones de sus sucursales;
- configurar carta, precios, branding, días y alertas de su tenant;
- consultar operación, clientes y reportes de sus sucursales;
- seleccionar una de sus sucursales para trabajar.

No puede:

- administrar otro restaurante;
- crear o eliminar tenants si la función está reservada al superadmin;
- leer clientes, caja, inventario, reservas o reportes de otro tenant;
- convertir su rol POS en rol de plataforma;
- usar un slug ajeno para ampliar su alcance.

Las funciones de administración deben comprobar `saas_puede_administrar_sucursal()` o su equivalente canónico y usar `USING` y `WITH CHECK` cuando corresponda.

## 6. Roles operativos y capacidades

Las vistas son sólo una restricción de interfaz. Nunca elevan el techo del rol. Toda operación sensible debe pasar además por `can()`/capacidad equivalente y por autorización server-side.

### `admin`

Es el jefe/admin operativo del tenant y de las sucursales que tenga autorizadas. Puede operar todas las vistas locales habilitadas por el plan: equipo, carta y precios, finanzas de sucursal, caja, anulaciones, descuentos, arqueo, inventario, mesas, cocina, impresoras y logs.

Su alcance sigue siendo el tenant/sucursal resueltos. No puede administrar la plataforma global por el solo hecho de ser `admin`.

### `encargado`

Opera mesas, caja, cocina, inventario, carta, propinas, premios, cortes y dashboard según sus vistas asignadas. Puede tener caja completa, anulaciones, descuentos, arqueo, inventario y mesas. No debe recibir automáticamente equipo, finanzas globales, configuración de plataforma ni otros tenants.

### `garzon`

Opera mesas propias, caja propia, carta, propinas y premios según sus capacidades. Puede cobrar o actuar sobre sus mesas y pedidos autorizados, pero no debe leer la caja total, modificar inventario, administrar personal ni operar mesas de otro tenant. Cualquier excepción debe ser una capacidad explícita y validada en servidor.

### `cocina`

Ve y gestiona la operación de cocina autorizada y puede consultar carta e inventario en modo lectura. No edita stock ni administra caja, personal, clientes o configuración del tenant.

### Excepción `mesas_crear`

Toda sesión operativa autenticada puede crear sectores/mesas cuando la función lo permite. La excepción sólo aplica a la sucursal resuelta y no concede `mesas_todas`, personal, finanzas ni acceso cross-tenant.

## 7. Cliente autenticado, cliente registrado y anónimo

El cliente final no es empleado, no es cuenta de plataforma y no hereda capacidades POS. Puede identificarse en un flujo comercial, pero esa identidad queda siempre dentro del tenant de la ruta pública visitada.

### Cliente anónimo

Puede usar, si la sucursal lo habilita:

- landing pública de la sucursal;
- carta pública y QR;
- autoservicio o solicitud de pedido;
- solicitud de reserva/agenda;
- contacto, mapa, teléfono, Instagram y enlaces públicos;
- registro inicial del club o beneficios.

Puede crear o consultar únicamente el estado de su propio flujo cuando el diseño de la función lo permite. No puede listar clientes, pedidos, reservas, mesas, caja, inventario ni personal.

### Cliente autenticado o identificado

Si un flujo pide correo, teléfono, código o cuenta de cliente, esa identidad sirve para continuar el flujo de esa sucursal/tenant. No convierte al cliente en `staff`, `admin`, `dueno` ni miembro de plataforma. No puede usar la autenticación de cliente para entrar a `/equipo` o a vistas operativas.

Una misma persona puede tener un registro independiente en BDM y otro en Restaurante A. No se deben fusionar automáticamente historiales, saldos, beneficios, reservas o pedidos entre tenants.

## 8. Superficies públicas y límite de visibilidad

La superficie pública se resuelve por la ruta, QR o enlace que contiene el slug de sucursal. El slug se valida en servidor y se transforma en la sucursal real; un slug inexistente o ambiguo debe producir bloqueo, no fallback a la última sucursal del navegador.

| Superficie                  | Puede ver/usar                                      | No puede hacer                                                 |
| --------------------------- | --------------------------------------------------- | -------------------------------------------------------------- |
| Landing de sucursal         | Branding, contacto y oferta de la sucursal visitada | Ver otra sucursal/tenant por cambiar parámetros sin validación |
| Carta pública/QR            | Carta publicada de la sucursal                      | Leer carta privada, menú interno o carta de otro tenant        |
| Autoservicio/pedido público | Crear o consultar su pedido dentro de la sucursal   | Crear pagos/caja internos o ver pedidos ajenos                 |
| Agenda/reserva              | Solicitar y continuar su reserva en la sucursal     | Listar agenda completa, clientes o reservas de otro tenant     |
| Club/beneficios             | Registrar su participación en el tenant actual      | Transferir saldo o historial automáticamente a otro tenant     |
| Contacto público            | Datos públicos del restaurante/sucursal actual      | Acceder a datos internos o de otra marca                       |

Las vistas públicas `menu_public_*`, `carta_theme_public` y las RPC de contexto deben conservar el filtro por sucursal/tenant. El header `x-pos-sucursal` puede seleccionar contexto público, pero nunca debe transformarse en autorización de escritura.

## 9. Reglas de autorización por capa

### Frontend

`AuthProvider` revalida la identidad, normaliza el rol y recorta las vistas al techo del rol. `AppShell` protege la navegación visual. `entryDestination()` controla únicamente el destino posterior al ingreso. Ninguna de estas piezas sustituye RLS.

### Contexto de sucursal

La URL es la fuente visible del local abierto; el almacenamiento local sólo conserva continuidad. Al cambiar de local se deben cambiar también token, cachés y claves locales. No reutilizar datos pendientes de una sucursal en otra.

### API server-side

Los handlers operativos deben usar `withTenant()`. El wrapper exige `x-pos-token` y `x-pos-sucursal`, llama a `pos_api_contexto(token, sucursal, accion)`, recibe `sucursal_id` resuelto por la base y detiene la solicitud si la RPC falla. No debe existir fallback que derive autorización sólo del header.

### PostgreSQL

La base es la autoridad final mediante:

- `saas_mi_rol()`, `saas_es_superadmin()` y `saas_puede_administrar_sucursal()`;
- `staff_login()`, `pos_whoami()`, `pos_actor()` y `pos_actor_sucursal()`;
- `pos_api_contexto()` para endpoints server-side;
- `tenant_rls_can_access()` y políticas RLS;
- triggers que derivan y validan `tenant_id` desde `sucursal_id`;
- claves foráneas compuestas sucursal/tenant;
- funciones RPC con `SECURITY DEFINER`, `search_path` explícito y grants mínimos.

No usar `user_metadata`, `localStorage`, nombres, correos, teléfonos, Origin, componentes ocultos o headers aislados para conceder autorización.

## 10. Rechazos obligatorios de cross-tenant

El comportamiento correcto es bloquear y auditar, no intentar “arreglar” silenciosamente el contexto:

1. Token de personal de BDM + slug de otra sucursal: `401/403`, sin consulta ni escritura.
2. Dueño de BDM + `sucursal_id` de otro tenant: RLS/RPC rechaza.
3. Superadmin trabajando en BDM + payload con `tenant_id` de otro restaurante: trigger/FK/RPC rechaza.
4. Cliente de una ruta pública + slug inexistente o cambiado a otro tenant: sólo se sirve la sucursal validada o se bloquea.
5. Garzón + endpoint de caja total, inventario de escritura o personal: rechazo por rol/capacidad.
6. Cocina + actualización de stock o caja: rechazo por capacidad.
7. PIN válido + sucursal no autorizada para ese empleado: `staff_login` no emite turno.
8. RPC de autorización ausente o con error: detener la operación; nunca usar fallback permisivo.
9. Registro de cliente con correo/teléfono existente en otro tenant: crear/usar el registro local del tenant actual, sin fusionar.

## 11. Contrato para futuros agentes

Antes de modificar una función:

1. Identificar si pertenece al plano SaaS, operativo o público.
2. Determinar el tenant y la sucursal de la operación.
3. Encontrar la RPC/RLS/migración canónica; no copiar SQL de `supabase/legacy/`.
4. Mantener separados `platformRole` y `role` operativo.
5. Validar actor, tenant, sucursal, capacidad, sesión y estado en servidor.
6. Aplicar `USING` y `WITH CHECK` en actualizaciones RLS.
7. Añadir o actualizar una prueba de intento cross-tenant.
8. Revisar grants `anon`, `authenticated` y `service_role`.
9. Invalidar o aislar cachés, colas y outbox al cambiar de sucursal.
10. Si falta contexto, bloquear por precondición. Nunca usar otro tenant como fallback.

## 12. Estado del patrón actual

La arquitectura actual ya contiene las barreras principales que materializan este contrato: selección autorizada de sucursal para superadmin y dueño, `staff_login` anclado al local real, `pos_api_contexto` con comprobación de token y sucursal, contexto público por slug validado, frontera explícita `tenant_id`/`sucursal_id`, y tests de integridad para operaciones de cocina, premios, sesiones y endpoints.

El riesgo principal para futuras modificaciones no es inventar otra jerarquía, sino romperla mediante una función nueva que confíe sólo en el frontend, en un header, en un slug o en un rol `admin` sin comprobar tenant y sucursal. Toda ampliación debe preservar el patrón anterior.

## Ficheros y migraciones de referencia

- [`PLATFORM-ROLES.md`](../PLATFORM-ROLES.md): contrato resumido de roles.
- [`CONTEXTO-AGENTES.md`](../CONTEXTO-AGENTES.md): reglas generales para agentes.
- [`ARQUITECTURA-SAAS.md`](ARQUITECTURA-SAAS.md): capas técnicas y principios.
- [`src/lib/access.ts`](../src/lib/access.ts): roles, vistas, capacidades y techos.
- [`src/lib/auth-context.tsx`](../src/lib/auth-context.tsx): autenticación y sesiones.
- [`src/lib/entry-routing.ts`](../src/lib/entry-routing.ts): continuidad y destino posterior.
- [`src/lib/tenant/withTenant.ts`](../src/lib/tenant/withTenant.ts): guardia server-side para APIs.
- [`supabase/migrations/`](../supabase/migrations/): única fuente canónica ejecutable.
- `20260912100000_platform_superadmin_tenant_owner_isolation.sql`: superadmin, dueño y administración de sucursales.
- `20260912103000_role_semantics_contract.sql`: separación semántica de roles.
- `20260912120000_operational_tenant_boundary.sql`: frontera tenant/sucursal, triggers y FK.
- `20260925021500_harden_pos_api_context_branch_scope.sql`: contexto seguro de API.
- `20261219050000_prioritize_superadmin_selected_branch_context.sql`: selección explícita de sucursal para superadmin.
- `20261220003000_enforce_kitchen_ticket_tenant_integrity.sql`: integridad de comandas de cocina.

> **Frase para futuros agentes:** el superadmin puede seleccionar cualquier tenant para soporte, pero sólo escribe en el tenant/sucursal actualmente seleccionados; dueño, jefe, encargado, garzón y cocina quedan limitados por sus asignaciones y capacidades; cliente y anónimo sólo operan dentro del tenant de la ruta pública visitada; BDM y los demás restaurantes no se ven entre sí.
