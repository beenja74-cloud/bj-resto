# BJresto — Operación y hosting hasta 20 clientes

**Estado:** guía de decisión para beta comercial  
**Actualización:** 13 de septiembre de 2026  
**Autor:** Manus AI

## Recomendación ejecutiva

Para llegar a los primeros 20 clientes, la opción recomendada es **Lovable para desarrollo y previews, Git como fuente de código, Supabase gestionado para backend y datos, y un hosting frontend gestionado**. No conviene comenzar con un VPS dedicado como primera plataforma de producción: agrega responsabilidad operativa en backups, TLS, actualizaciones, firewall, observabilidad y recuperación sin aportar una ventaja necesaria para veinte clientes.

La primera configuración práctica es:

| Componente      | Recomendación inicial                                                   | Motivo                                                                          |
| --------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Desarrollo      | Lovable conectado a Git                                                 | Iteración rápida, previews y continuidad de código                              |
| Frontend        | Lovable Hosting o Cloudflare Workers/Pages                              | Despliegue simple, CDN y rollback razonable                                     |
| Backend y datos | Supabase gestionado                                                     | PostgreSQL, Auth, Storage, RLS, RPC y Edge Functions ya forman parte del diseño |
| Observabilidad  | Sentry desde staging                                                    | Errores, trazas, releases y source maps sin esperar producción                  |
| QA              | Proyecto Supabase staging separado                                      | Pruebas de roles, sucursales y concurrencia sin tocar clientes                  |
| Dominio         | Un dominio principal y subdominios por tenant sólo cuando sea necesario | Reduce complejidad inicial y deja camino para custom domains                    |
| Backup          | Backups gestionados más exportación periódica verificada                | Recuperación independiente del proveedor                                        |

Lovable documenta que el código y los datos son portables, que el frontend puede moverse a plataformas gestionadas o infraestructura propia y que el backend puede permanecer en Supabase gestionado o migrarse a Supabase autohospedado.[1] Cloudflare documenta soporte para React + Vite y TanStack Start en Workers, por lo que es una alternativa técnicamente compatible con una evolución serverless.[2] Vercel ofrece capacidades específicas para SaaS multi-tenant, dominios y certificados automáticos, aunque introduce una dependencia adicional de plataforma y conviene reservarla para cuando el producto necesite onboarding de dominios a mayor escala.[3]

## Fases recomendadas

### Fase A — Preparación técnica

Se mantienen tres ambientes independientes: desarrollo, staging y producción. Cada uno tiene su proyecto Supabase o límites claramente separados, su propio conjunto de secretos y sus propios dominios. El repositorio conserva el código y las migraciones; la plataforma sólo ejecuta builds y despliegues reproducibles.

El pipeline mínimo ejecuta `pnpm check`, `pnpm test`, `pnpm lint`, `pnpm build`, los verificadores de Supabase y los E2E de staging. Un release no debe promoverse si el typecheck, build o una prueba de aislamiento falla.

### Fase B — Primeros cinco clientes

Se opera con un único proyecto de producción Supabase multi-tenant, siempre que el aislamiento RLS, las funciones protegidas, los backups y el monitoreo estén aprobados. Cada cliente recibe un tenant y una o más sucursales. Se evita crear una base por cliente porque fragmentaría migraciones, observabilidad y soporte demasiado pronto.

Se habilita Sentry en frontend y servidor. La configuración debe usar un DSN por ambiente, release versionado, filtros de datos sensibles y source maps privados. La documentación de Sentry recomienda cargar el SDK antes de la aplicación y subir source maps para que los errores de producción sean legibles.[4]

### Fase C — De seis a veinte clientes

Se formalizan límites de uso por tenant, alertas de latencia, errores por RPC, colas pendientes, fallos de workers, sesiones de caja abiertas y crecimiento de almacenamiento. Se añade una revisión semanal de backups restaurados en un proyecto temporal.

En esta fase se puede mover el frontend a Cloudflare o Vercel si se requiere mayor control de dominios, reglas de caché o distribución global. El backend no necesita migrarse: Supabase sigue siendo la autoridad de datos y autorización.

## Criterios para elegir plataforma frontend

| Opción                   | Encaje con BJresto                              | Ventajas                                                                                 | Riesgos o límites                                                                                            | Decisión                                 |
| ------------------------ | ----------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| Lovable Hosting          | Alto para desarrollo y beta inicial             | Integración directa con editor, previews, dominios y operación administrada              | Menor control fino sobre runtime y observabilidad que una plataforma dedicada                                | Opción por defecto hasta validar demanda |
| Cloudflare Workers/Pages | Alto para frontend y algunas rutas serverless   | CDN global, despliegue edge y compatibilidad documentada con React/Vite y TanStack Start | Revisar compatibilidad exacta del runtime SSR, bindings y límites de ejecución antes de migrar               | Mejor alternativa de crecimiento         |
| Vercel                   | Alto si se priorizan dominios por tenant        | Integración madura, SSL y patrones explícitos para multi-tenant                          | Coste y dependencia de plataforma; revisar el runtime de TanStack Start                                      | Buena alternativa para custom domains    |
| VPS dedicado             | Adecuado cuando exista necesidad operativa real | Control total, Sentry self-hosted y costes previsibles a más escala                      | Backups, seguridad, TLS, despliegues, alta disponibilidad y respuesta a incidentes quedan a cargo del equipo | No recomendado como primer paso          |
| Netlify                  | Adecuado para frontend estático                 | Flujo simple y CDN                                                                       | Revisar SSR, funciones y compatibilidad con el runtime actual                                                | Alternativa secundaria                   |

## Arquitectura de dominios

Durante la beta se recomienda un dominio principal para la aplicación y rutas de sucursal, por ejemplo `app.example.com/carta/sucursal`. Cuando exista una necesidad comercial real, se puede evolucionar a `cliente.example.com` o dominios propios. La resolución del tenant no debe depender únicamente del hostname: siempre debe validarse contra la sesión, el tenant y la sucursal en PostgreSQL.

## Observabilidad y Sentry

Sentry debe instalarse primero en staging con eventos de prueba controlados. Se deben capturar errores de render, errores de navegación, fallos de RPC, errores de workers y métricas de latencia sin enviar contraseñas, PIN, tokens, correos completos, payloads de pago ni datos personales innecesarios.

La configuración mínima debe separar proyectos por ambiente, etiquetar `release`, `tenant_id` anonimizado y `sucursal_id` sólo cuando exista una justificación operativa, configurar `tracesSampleRate` conservador y subir source maps desde CI. La integración debe revisarse junto con la política de privacidad antes de activar Session Replay.

## Seguridad operativa

No se comparte la contraseña de una cuenta QA en documentación, commits, issues ni archivos de configuración. Las claves `service_role` sólo viven en Edge Functions o servidores protegidos. El frontend usa únicamente claves publicables. Las cuentas de prueba deben tener mínimo privilegio y datos sintéticos con claves idempotentes.

Las advertencias de Supabase sobre objetos GraphQL visibles y funciones `SECURITY DEFINER` ejecutables por `anon` deben revisarse antes de producción. Las funciones de carta pública, autoservicio y login POS pueden ser intencionalmente públicas, pero las funciones administrativas, financieras y de auditoría deben tener grants y validaciones explícitos.

## Checklist de salida a producción

| Control        | Criterio de aprobación                                                                 |
| -------------- | -------------------------------------------------------------------------------------- |
| Migraciones    | Lista revisada, aplicada en staging y respaldada                                       |
| Aislamiento    | Dos tenants y dos sucursales sin lecturas ni mutaciones cruzadas                       |
| Roles          | Dueño, encargado, garzón, cocina y equipo de plataforma probados con mínimo privilegio |
| Caja y pagos   | Efectivo exige jornada de la misma sucursal; pagos y propinas concilian                |
| Offline/outbox | Reintentos idempotentes, locks por sucursal y cuarentena verificados                   |
| Backups        | Restauración de prueba con conteos y relaciones comparados                             |
| Observabilidad | Sentry recibe un evento controlado y no captura secretos                               |
| Rollback       | Release anterior y migración correctiva documentados                                   |
| Privacidad     | Logs, errores y analítica excluyen datos sensibles innecesarios                        |
| Costos         | Límites y alertas configurados por proveedor                                           |

## Conclusión

La decisión prudente es continuar con Lovable como entorno de construcción y Supabase gestionado como backend, mientras el frontend se mantiene en Lovable Hosting durante la beta. Cloudflare es la primera alternativa de evolución técnica y Vercel es una alternativa especialmente atractiva si el producto necesita muchos dominios por cliente. Un VPS dedicado debe entrar después de demostrar una necesidad de control, coste o cumplimiento que justifique operar la infraestructura directamente.

## Referencias

[1]: https://docs.lovable.dev/tips-tricks/deployment-hosting-ownership "Lovable — Deployment, hosting, and ownership options"
[2]: https://developers.cloudflare.com/workers/framework-guides/web-apps/ "Cloudflare Workers — Web applications"
[3]: https://vercel.com/solutions/multi-tenant-saas "Vercel — Multi-tenant SaaS"
[4]: https://docs.sentry.io/platforms/javascript/guides/react/ "Sentry — React integration and source maps"
