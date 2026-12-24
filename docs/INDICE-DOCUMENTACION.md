# Índice de documentación BJresto

## Documentación vigente

| Documento                                                              | Propósito                                                            |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| [`../README.md`](../README.md)                                         | Entrada general del proyecto                                         |
| [`CONTINUIDAD-AGENTES.md`](CONTINUIDAD-AGENTES.md)                     | Punto de entrada para agentes: estado, historial y siguiente trabajo |
| [`ARQUITECTURA-SAAS.md`](ARQUITECTURA-SAAS.md)                         | Arquitectura multi-tenant vigente y contratos de diseño              |
| [`IDENTIDAD-PUBLICA-SUCURSALES.md`](IDENTIDAD-PUBLICA-SUCURSALES.md)   | Metadata SSR, logo social, favicon y manifest por sucursal           |
| [`OPERACION-HOSTING-20-CLIENTES.md`](OPERACION-HOSTING-20-CLIENTES.md) | Hosting, operación y crecimiento inicial                             |
| [`../ONBOARDING-DESARROLLADOR.md`](../ONBOARDING-DESARROLLADOR.md)     | Incorporación técnica y validaciones                                 |
| [`../PLATFORM-ROLES.md`](../PLATFORM-ROLES.md)                         | Roles y permisos de plataforma                                       |
| [`../PRIVACIDAD-CLIENTES.md`](../PRIVACIDAD-CLIENTES.md)               | Reglas de privacidad de clientes                                     |
| [`../roadmap.md`](../roadmap.md)                                       | Roadmap técnico y comercial                                          |
| [`../supabase/README.md`](../supabase/README.md)                       | Migraciones, seeds y operación Supabase                              |
| [`../supabase/SECURITY-AUDIT.md`](../supabase/SECURITY-AUDIT.md)       | Controles de seguridad de base de datos                              |

## Material archivado

`ARCHIVO/` contiene reportes de auditoría, entregas, prompts y decisiones sustituidas. Ese material conserva trazabilidad, pero no forma parte de la experiencia operativa ni debe ejecutarse como instrucción actual.

Las migraciones aplicadas permanecen en `supabase/migrations/` porque son la historia incremental de la base. Los archivos de bootstrap, snapshots SQL, seeds y diagnósticos históricos no se consideran rutas de despliegue vigentes.

## Regla de publicación

La documentación nueva debe describir la plataforma como SaaS multi-tenant. Los antecedentes de diseño, prototipos y decisiones sustituidas se guardan en `ARCHIVO/` y no se enlazan desde la documentación de producto salvo que una revisión histórica lo requiera.
