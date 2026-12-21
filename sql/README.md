# SQL fuera de la historia canónica

La carpeta `sql/archive/` conserva scripts sueltos históricos que alguna vez se aplicaron manualmente desde SQL Editor. No se consideran migraciones ejecutables.

Las actualizaciones vigentes deben vivir exclusivamente en `supabase/migrations/`, con timestamp, revisión, validación en staging y rollback documentado cuando corresponda.

| Ruta archivada                                                | Motivo                                                                                        |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `sql/archive/20260912-loose-sql/fix-cobro-permisos-dueno.sql` | Corrección puntual histórica; reemplazada por migraciones versionadas de autorización.        |
| `sql/archive/20260912-loose-sql/saas-restaurantes-crud.sql`   | CRUD histórico de restaurantes y sucursales; no debe aplicarse fuera de la historia canónica. |

No copiar fragmentos de estos archivos a producción. Si una regla aún falta, crear una migración nueva que incluya aislamiento por tenant, RLS, `SECURITY DEFINER`, `search_path` seguro e idempotencia.
