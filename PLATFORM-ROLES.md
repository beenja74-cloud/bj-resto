# Roles de plataforma y tenant

## Regla de negocio

BJresto distingue dos niveles de identidad. El **superadmin de plataforma** pertenece al equipo que opera el SaaS. El **dueño/admin de tenant** es un cliente: administra únicamente su restaurante y las sucursales que tenga asignadas. Ser `admin` dentro de un restaurante no concede acceso a otros restaurantes, al equipo de desarrollo ni a los datos de clientes de otros tenants.

Los clientes de los restaurantes son datos pertenecientes al tenant correspondiente. El superadmin de plataforma puede operar funciones de soporte autorizadas, mientras que el dueño de un restaurante sólo puede consultar y modificar los registros de sus propias sucursales conforme a las políticas RLS.

## Allowlist de plataforma

La función `saas_es_superadmin()` reconoce únicamente estas cuentas de plataforma:

| Cuenta                           | Nivel                             |
| -------------------------------- | --------------------------------- |
| `icsllstm@gmail.com`             | Superadmin                        |
| `beenja74@gmail.com`             | Superadmin                        |
| `epcs0001@gmail.com`             | Superadmin                        |
| `benjamingonzalez3312@gmail.com` | Equipo de desarrollo / superadmin |

El grupo lógico `devteam` queda representado por esta allowlist explícita. No se concede superadmin por tener el rol `admin` de POS, por figurar en `saas_admins`, por tener una sucursal asignada ni por enviar un PIN.

## Reglas de aislamiento

`saas_es_admin()` y `saas_es_dueno()` significan ahora dueño/admin de tenant o superadmin. No incluyen operadores. Las funciones de administración de sucursal verifican `saas_puede_administrar_sucursal(sucursal_id)`.

Los dueños sólo pueden leer y modificar su restaurante, sus sucursales, su personal, sus asignaciones de usuario, la configuración del tenant, días operativos y alertas de sus sucursales. La creación o eliminación de restaurantes y sucursales queda reservada al superadmin de plataforma.

El equipo de plataforma, solicitudes de demo, configuración demo, desarrolladores, correos de administración y branding global quedan reservados al superadmin. El branding propio del cliente debe residir en los campos de su sucursal o restaurante, no en la configuración global de la plataforma.

## Contratos que no deben romperse

El frontend puede ocultar controles, pero la seguridad efectiva está en RLS y RPC. Toda nueva función administrativa debe validar el tenant por `sucursal_id` o `restaurante_id`, mantener `search_path` explícito, revocar `EXECUTE` público cuando no corresponda y agregar una prueba de intento cross-tenant.

## Roles operativos del tenant

Dentro del restaurante, `admin` se interpreta como **admin_sucursal / dueño operativo del tenant**: administra sólo su restaurante y las sucursales autorizadas. No es `superadmin` y no puede administrar la plataforma.

La capacidad `finanzas_sucursal` es exclusivamente local. Sólo permite consultar márgenes, costos, pagos, propinas y reportes de la sucursal activa; nunca habilita finanzas globales ni datos de otros tenants. `encargado` y `garzon` no reciben esa capacidad por defecto.

## Matriz operativa para agentes

| Rol         | Vistas máximas                                                                | Capacidades clave                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `admin`     | Todas las vistas locales                                                      | Equipo, menú, finanzas de sucursal, caja completa, anulaciones, descuentos, arqueo, inventario, mesas, cocina, impresoras y logs. |
| `encargado` | Mesas, caja, cocina, inventario, carta, propinas, premios, cortes y dashboard | Caja completa, anulaciones, descuentos, arqueo, inventario y mesas. No menú, finanzas, impresoras, logs ni equipo.                |
| `garzon`    | Mesas, caja propia, carta, propinas y premios                                 | Cobro propio, descuentos y mesas propias.                                                                                         |
| `cocina`    | Cocina, carta e inventario de lectura                                         | Cocina e inventario de lectura.                                                                                                   |

Las vistas asignadas son una restricción adicional: una asignación nunca supera el techo del rol. El superadmin de plataforma, al entrar a una sucursal para soporte autorizado, conserva su identidad global (`platformRole: "superadmin"`) y puede recibir una sesión operativa administrativa de interfaz; la base continúa siendo la autoridad final.

La capacidad `mesas_crear` se concede a toda sesión operativa autenticada para permitir la configuración diaria del salón. Siempre queda limitada a la sucursal resuelta por el servidor; no concede `mesas_todas`, administración de personal ni acceso cross-tenant.
