# Auditoría de seguridad

## Fase 1 — Endurecimiento aplicado (migración `security_hardening_phase1`)

### 1. Funciones privilegiadas cerradas a anónimo

Antes, 143 funciones `SECURITY DEFINER` eran ejecutables por el rol `anon`
(cualquier persona en internet sin iniciar sesión). Se revocó `EXECUTE` de
`anon` en 72 funciones que requieren autenticación:

- `admin_*`: gestión de logs, PINs y sesiones del personal
- `carta_export`, `carta_import`, `carta_wipe`: administración de la carta
- `saas_*`: gestión de equipo, sucursales, plan, accesos y logs del SaaS
- `pos_*`: caja, clientes, cupones, premios, pagos y pedidos
- `staff_*`: login, logout, historial y estadísticas del personal

Permanecen ejecutables por `anon` las funciones genuinamente públicas: carta
pública, autoservicio del cliente, helpers de RLS, verificaciones de estado,
login y registro.

### 2. Columnas sensibles protegidas

| Tabla             | Antes                           | Ahora                                                                           |
| ----------------- | ------------------------------- | ------------------------------------------------------------------------------- |
| `saas_equipo`     | UPDATE sobre todas las columnas | UPDATE sólo sobre `nota`                                                        |
| `saas_sucursales` | UPDATE sobre todas las columnas | UPDATE sólo sobre `nombre`, `logo_url`, `color`, `direccion`, `comuna`, `notas` |

Las columnas `rol`, `activo`, `correo` (en `saas_equipo`) y `activa`,
`precio_dia`, `plan`, `vistas_plan`, `slug` (en `saas_sucursales`) ya no se
pueden cambiar directamente desde el navegador. Sus cambios van por funciones
`SECURITY DEFINER` que validan autoridad (`saas_equipo_guardar`,
`saas_encender`, `saas_plan_guardar`, etc.).

### 3. Políticas reparadas (aislamiento entre sucursales)

| Tabla                     | Política                      | Antes                                                           | Ahora                                                   |
| ------------------------- | ----------------------------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| `table_locks`             | `avisos de mesa en edicion`   | `USING(true)` / `WITH CHECK(true)` — todos ven y editan todo    | `pos_pertenece_a_sucursal(sucursal_id)` — sólo tu local |
| `autoservicio_decisiones` | `staff lee decisiones`        | `USING(true)` — cualquier empleado ve todos los locales         | `pos_pertenece_a_sucursal(sucursal_id)`                 |
| `autoservicio_decisiones` | `staff registra decisiones`   | `WITH CHECK(true)` — inserta en cualquier local                 | `pos_pertenece_a_sucursal(sucursal_id)`                 |
| `autoservicio_cobros`     | `autoservicio_cobros_lectura` | `USING(true)` — cualquier empleado ve cobros de cualquier local | Filtra por `order_id → orders.sucursal_id`              |

### Resultado

Las alertas de Supabase pasaron de 442 a 372. Las 94 restantes de
`anon_security_definer_function_executable` corresponden a funciones
públicas intencionales (carta, autoservicio, helpers de RLS, login).

---

## Auditoría anterior: vistas de `access.ts` vs. protección real en la base

Pregunta que se responde acá: **¿qué pasa si alguien edita el estado de React
o llama la API directo, sin pasar por el menú?**

Orden de scripts: `setup.sql` → `pos-schema.sql` → … → `pos-identidad.sql` →
`pos-blindaje.sql` → **`pos-vistas-rls.sql`** (nuevo).

| Vista (access.ts)           | Tablas / RPC                                                    | Protección en la base                                                                                                                                      | Estado                                                   |
| --------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| mesas                       | `sections`, `restaurant_tables`, `orders`, `order_lines`        | RLS: turno válido (`pos_has_session()`)                                                                                                                    | OK — todo el personal opera el salón                     |
| cocina                      | `kitchen_tickets`                                               | RLS: turno válido                                                                                                                                          | OK                                                       |
| caja / caja_propia          | `payments`, `cash_sessions`, `cash_movements`                   | Escritura revocada (sólo `pos_checkout` y funciones de caja, que validan con `pos_authorize`); lectura ahora exige vista de caja/cortes/dashboard/finanzas | Corregido en `pos-vistas-rls.sql`                        |
| cortes / dashboard          | mismas tablas de dinero                                         | igual que caja                                                                                                                                             | Corregido                                                |
| finanzas                    | `finance_settings` (+ lectura de pagos)                         | Lectura y escritura exigen la vista `finanzas`                                                                                                             | Corregido (antes bastaba cualquier turno)                |
| inventario / inventario_ver | `inventory_items`, `inventory_movements`, `menu_item_recipes`   | Lectura: `inventario` o `inventario_ver`; escritura: sólo `inventario`                                                                                     | Corregido (cocina ya no puede ajustar stock por API)     |
| menu / carta                | `menu_categories`, `menu_items`                                 | Lectura pública sólo de platos disponibles; escritura con turno                                                                                            | OK (pendiente menor: cualquier turno puede editar carta) |
| impresoras                  | `printer_profiles`, `print_jobs`                                | Lectura con turno (la app necesita destino de impresión); cambiar perfiles exige la vista `impresoras`                                                     | Corregido                                                |
| logs                        | `app_logs`, `app_log_sessions`, `app_log_devices`               | Sin `grant` a `anon`/`authenticated`: sólo se leen por RPC que valida `pos_is_admin()`                                                                     | OK desde antes                                           |
| propinas                    | pagos propios                                                   | vía RPC del garzón                                                                                                                                         | OK                                                       |
| —                           | `staff`, `user_roles`, `staff_sessions`, `staff_login_attempts` | RLS de admin / sin acceso directo                                                                                                                          | OK                                                       |

## Puntos que siguen siendo decisión de negocio

- **Edición de carta**: hoy cualquier turno válido puede escribir en
  `menu_items`. Si se quiere restringir a la vista `menu`, es el mismo patrón
  de `pos-vistas-rls.sql`.
- **Bloqueo de mesas** (`table_locks`): es un aviso, no un candado. Dos
  garzones pueden guardar sobre la misma mesa y el último gana. La UI ahora lo
  dice explícitamente.
- `pos_can` mantiene `caja_ajuste = false` para no-admin: los ajustes de caja
  siguen siendo exclusivos del administrador.

## Pendiente (fases 2 a 4 del plan de seguridad)

Ver `roadmap.md` → «Endurecimiento de seguridad — fases pendientes».
