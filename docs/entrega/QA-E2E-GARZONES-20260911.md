# QA/E2E de garzones — 11 de septiembre de 2026

## Entorno

La prueba se ejecutó sobre la vista previa pública de BJresto en el puerto 4173, usando la sucursal `Demo QA Dos · Casa QA Dos`.

## Correcciones y regresiones verificadas

Los errores históricos encontrados en la bitácora fueron `ReferenceError: Check is not defined` en `/demo` y errores de hidratación asociados a rutas antiguas de competencia. La versión actual contiene los imports de `Check` en `demo.tsx` y `auth.tsx`. Las rutas sensibles `demo`, `ingreso` y `garzon` tienen SSR desactivado porque dependen de sesión y estado del navegador. Las rutas antiguas de competencia que originaron los registros de hidratación no existen en el build actual, por lo que no se reprodujeron.

Se añadió `scripts/verify-qa-regressions.mjs` como guard de regresión. Confirmó seis comprobaciones correctas: imports de `Check`, SSR desactivado en las tres rutas sensibles y existencia del alcance `Todo el equipo` en el panel de garzones.

TypeScript, Vitest y build Vite finalizaron con código de salida 0. El build sólo mantiene la advertencia no bloqueante del glob de PWA sin archivos coincidentes.

## Flujo E2E ejecutado

Primero se verificó el rechazo esperado del PIN documentado en los seeds locales (`123456`) contra el entorno remoto. Después, con autorización explícita, se generó el PIN temporal `739184` para `Ana QA Dos` desde **Equipo y accesos → PIN**.

El ingreso se completó correctamente desde `/ingreso?sucursal=demo-qa-dos-5ce74ba1`. La aplicación abrió el mapa de mesas con sesión **Garzón**, mostrando únicamente los módulos autorizados: mapa de mesas, carta y QR, mis propinas, premios y descuentos, cobro de mesas, carta pública y cierre de turno.

Se abrió `/garzon?sucursal=demo-qa-dos-5ce74ba1` y cargó el panel restringido de garzón. Se verificaron las métricas de turno, propinas, historial, ticket promedio y la navegación limitada. El flujo no expuso las vistas administrativas de cocina, inventario, finanzas, logs o panel general como módulos operativos del garzón.

El turno temporal se cerró mediante **Cerrar turno**, devolviendo la aplicación a la carta pública. Luego se inició sesión administrativa y se rotó el PIN a un valor nuevo, invalidando el PIN temporal utilizado en la prueba. El PIN temporal ya no debe considerarse válido.

La consola del navegador no mostró errores nuevos durante la ronda QA.

## Resultado

El flujo E2E de garzones queda **aprobado**: asignación de PIN temporal, autenticación por PIN, apertura de turno, alcance restringido, panel de propinas, cierre de turno y rotación posterior de credencial fueron verificados en la vista previa conectada a Supabase.

## Próximos pasos recomendados

Repetir este flujo en staging con una segunda cuenta de garzón para validar aislamiento entre empleados y ejecutar una prueba con una mesa QA controlada. Antes de producción, mantener la rotación de PINs de prueba y no ejecutar seeds de demo sobre bases de clientes reales.
