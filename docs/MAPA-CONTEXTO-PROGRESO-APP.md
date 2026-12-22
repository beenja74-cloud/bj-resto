# Mapa de contexto y progreso de BJresto

> **Instantánea:** 22 de diciembre de 2026. Este documento orienta sobre arquitectura y tareas; los estados operativos cambian. Antes de tocar pedidos, suscripciones, sucursales o personal, vuelve a consultar Supabase y el código desplegado. No contiene IDs ni datos comerciales de clientes.

## Panorama

BJresto es una aplicación web SaaS multi-tenant. El tenant representa al restaurante y la **sucursal** es la unidad operativa. Las filas de operación deben resolver `sucursal_id` y `tenant_id` en servidor; un slug, parámetro URL, estado local o valor enviado por el navegador no autoriza acceso.

- **Interfaz:** TanStack Start, React, TypeScript y Vite. Las rutas componen páginas públicas, administración SaaS y POS.
- **Estado y operación offline:** Zustand, React Query, IndexedDB y cola/outbox; la base de datos sigue siendo autoridad de pedidos, personal, caja y permisos.
- **Backend:** Supabase Auth, PostgreSQL/RLS, RPCs con autorización, triggers, Storage y Realtime.
- **Automatización:** migraciones en `supabase/migrations/`, Edge Functions, workers y tareas `pg_cron`.

## Mapa de rutas y módulos

| Ámbito                           | Rutas representativas                                                                                                                                             | Fuente principal                                                               |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Público y producto               | `/`, `/acerca-de`, `/elproducto`, `/tumarca`, `/demo`, `/contacto`, `/privacidad`, `/terminos`                                                                    | `src/routes/`                                                                  |
| Carta y experiencia por sucursal | `/restaurante/$sucursal`, `/carta/$sucursal`, `/c/$sucursal`, `/pedido/$tableId`                                                                                  | `src/routes/`, loaders SSR y RPC pública allowlisted                           |
| Acceso y equipo SaaS             | `/entrar`, `/ingreso`, `/acceso`, `/equipo`, `/saas`                                                                                                              | `src/routes/`, `src/lib/saas.ts`                                               |
| POS                              | `/admin`, `/mesas`, `/garzon`, `/caja`, `/cocina`, `/cocina-tv`, `/inventario`, `/menu`, `/dashboard`, `/finanzas`, `/cortes`, `/premios`, `/impresoras`, `/logs` | `src/routes/`, `src/components/pos/`, `src/store/pos/`                         |
| Contratos y datos                | —                                                                                                                                                                 | `src/lib/`, `src/lib/access.ts`, `supabase/migrations/`, `supabase/functions/` |

Para arquitectura canónica, roles, branding público y escalamiento, véanse [`ARQUITECTURA-SAAS.md`](ARQUITECTURA-SAAS.md), [`../PLATFORM-ROLES.md`](../PLATFORM-ROLES.md), [`IDENTIDAD-PUBLICA-SUCURSALES.md`](IDENTIDAD-PUBLICA-SUCURSALES.md) y [`PLAN-ESCALAMIENTO-MODULAR.md`](PLAN-ESCALAMIENTO-MODULAR.md).

## Contratos de producto que suelen confundirse

### Acceso diario versus plan de funciones

`SaasGate` permite entrar a operación cuando la sucursal está activa **y** el día correspondiente está habilitado. La vigencia se registra en `saas_dias`, con fechas asociadas a la sucursal. El campo `plan`/`vistas_plan` determina capacidades o vistas; por sí solo no representa una cobertura de 7, 30 o 365 días. Antes de interpretar una sucursal como pagada, vencida o desactivada, comprobar ambos conceptos y la RPC vigente. Las fechas, importes e identificadores de las cuentas se mantienen fuera de este repositorio.

La auditoría del 22-12-2026 detectó brechas entre expectativas de duración del SaaS y los días efectivamente registrados, además de riesgo de confusión por registros de sucursal archivados/duplicados. No se cambiaron planes, días, estado de sucursal ni automatizaciones comerciales. El job `bjresto-expire-demos` debe revisarse porque su lógica de expiración de demos no contrasta expresamente los días pagos de `saas_dias` antes de desactivar; la revisión/corrección quedó pendiente.

### Cupo de garzones

La función desplegada `saas_jefe_garzon_crear` aplica el límite de dos garzones activos sólo a `plan IN ('basico', 'basic')`. Para planes completos (`full`) y `pro` no se activa ese límite en esa función. Si se cambia el catálogo de planes, actualizar conjuntamente código, textos de interfaz y pruebas; no replicar el límite en otro flujo sin una decisión de producto explícita.

### Pedidos, cocina y dinero

El flujo central relaciona mesa → pedido → líneas y comandas de cocina → pago/caja. La integridad entre relaciones ahora usa claves compuestas por registro y scope (`sucursal_id`, `tenant_id`) para POS y módulos conectados. La migración [`../supabase/migrations/20261222151713_enforce_branch_tenant_relationships.sql`](../supabase/migrations/20261222151713_enforce_branch_tenant_relationships.sql) añadió FKs compuestas y validó las relaciones limpias. Dos referencias históricas fuera de scope (una remoción de línea/pedido y una asignación mesa/garzón) quedaron intactas bajo constraints `NOT VALID`; se preservó el histórico y las constraints bloquean nuevas relaciones o cambios de sus columnas referenciales que creen vínculos fuera de scope. No se corrigió ni cobró ninguna cuenta pagada.

Una diferencia histórica entre evidencia de cocina y cuenta de un pedido ya pagado quedó pendiente de revisión humana. No reconstruir líneas ni modificar total, pago o estado de mesas pagadas sin autorización concreta para ese ajuste, evidencia y comprobación posterior.

## Progreso y pendientes al 22-12-2026

- **Auditoría POS:** cero cruces actuales en mesa/pedido, línea/pedido, línea/producto, cocina/pedido y pago/pedido. Se preservó una remoción histórica fuera de scope; hay además una asignación histórica de garzón entre sucursales que no se cambió. Nuevos vínculos están protegidos por FKs compuestas.
- **Cobertura tenant/sucursal:** se agregaron FKs de sucursal/tenant faltantes en inventario, beneficios y alertas de seguridad, y relaciones compuestas entre entidades POS, personal, clientes, caja, carta, inventario, impresoras y terminales. Los registros anteriores se conservaron.
- **Suscripciones:** separar concepto de plan (funciones) de días cubiertos (acceso). Reconciliar de manera auditada las cuentas señaladas por el propietario; no reactivar ni modificar días/planes desde este documento.
- **Automatización:** verificar que la expiración de una demo no desactive indebidamente una sucursal con cobertura pagada y añadir pruebas de borde antes de cambiar el cron.
- **Gestión multi-sucursal:** diseñar alta/clonación idempotente de sucursales con cambio de nombre, carta y landing, conservando scope, roles, branding, accesos, días, inventario y vínculos; no clonar con SQL manual ni copiar datos entre tenants sin definición y autorización.
- **Validación operativa:** los tests de interfaz/flujo con personal real requieren fixtures QA y sesión autenticada del tenant correcto. La auditoría de producción no sustituye pruebas de usuario ni autoriza ajustes financieros.

## Reglas para actualizar este mapa

1. Mantener fecha explícita y separar hechos de código de instantáneas de producción.
2. No guardar aquí IDs de pedidos, sucursales, clientes, cuentas, importes, credenciales, PIN ni datos personales.
3. Antes de actuar, volver a inspeccionar la versión desplegada y Supabase; una nota fechada no demuestra el estado actual.
4. Al cerrar un cambio, anotar migración/commit, pruebas y pendientes sin afirmar que una operación está corregida si sólo se auditó.


## Actualización 22-12-2026 — motores de escalamiento (~45 %)

Rama `feat/motores-escalamiento-20261222`. Avance de código del plan modular ~45 %: Fases 0–1 con evidencia (línea base, contratos Zod, fronteras ESLint), Fase 2 iniciada (piloto garzonaje con selector Zustand y `MesasAdmin` migrado), Fase 3 avanzada (coordinador offline genérico + cola real v4 con persist-before-reflect), Fase 4 avanzada (adaptador de garzonaje), Fase 5 iniciada (servicios pedidos/cocina/carta con aislamiento probado). Fases 6–8 pendientes. Deuda local saldada: lockfile único pnpm y CI en Corepack, `Suspense` completos en `equipo.tsx`, lazy de gráficos en `finanzas.tsx` (ruta `equipo` ~287 kB → ~68 kB). Bloqueos externos sin cambios: staging/RLS/E2E/pagos/backups/CI real en GitHub. Detalle y evidencia en `docs/PLAN-ESCALAMIENTO-MODULAR.md` y sección 11 de `DEUDA-HISTORICA-INFORME.md`.
