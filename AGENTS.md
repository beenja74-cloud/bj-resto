- Resolve public startup branding through a root loader and a public server function before SSR, then reuse that snapshot during hydration; this prevents cached/default/global styles from flashing sequentially without touching the external database.
- Keep branding normalization and CSS calculation browser-safe with lazy browser-client imports; SSR must use the same validated palette and typography as interactive updates.
- Only operational and staff-entry routes inherit a stored branch into the URL; public and global-management destinations keep their own URLs so shared links cannot carry a previous restaurant's context.
- Connection health probes share in-flight work and short-lived results, with bounded exponential recovery delays; operational polling is not a database keep-alive scheduler.

- Centralize entry destinations and session continuation URLs in entry-routing; preserve return screens through access selection, but branch hints never override verified staff assignments.
- Use SessionControls for workplace exits: pause live subscriptions, block pending offline operations, clear private query state, and reload before changing branches.
- Reverify chief assignments when selecting a workplace and resolve the target role without cached authorization; this prevents revoked access and previous-branch state from carrying into a switch.
- Generate the offline worker into .output/public with no HTML fallback; register only through offline-app and refuse preview/dev/iframe contexts, because cached app shells must never mask editor changes.
- Use content-hashed client assets for offline deployment and one public manifest without changing installed start_url; this keeps asset revisions safe on the published hosting platform.
- LAN printing uses a device/branch-paired HTTPS bridge with explicit printer and origin allowlists; never POST HTTP to a raw ESC/POS TCP port or route LAN traffic through the cloud.
- Persist successfully read printer profiles per tenant for outages; failed cloud reads must not erase the last confirmed configuration.
- Import presentation photography through asset pointers, prioritize only the cover and lazy-load section images; this keeps media lightweight without changing stored branding.

- Keep local agenda and reservation queries keyed by explicit branch slug; public QR dialogs must not unmount the menu or change table parameters, and reservation data is accessible only through assignment-checked RPCs.

## Authorization contract for agents

- Keep two role planes separate. Platform roles are `superadmin`, `dueno` and `operador`; tenant-operational roles are `admin`, `encargado`, `garzon` and `cocina`. A platform role must never be silently normalized into an operational staff role.
- `superadmin` is the global SaaS team. When authenticated and operating a selected branch, its effective UI session is administrative (`kind: "admin"`, `role: "admin"`, all operational views) and must retain `platformRole: "superadmin"`. Platform access still comes from canonical Supabase RPCs/RLS, not localStorage or UI checks.
- Operational view ceilings are: `admin` all local views; `encargado` mesas, caja, cocina, inventario, carta, propinas, premios, cortes and dashboard; `garzon` mesas, caja propia, carta, propinas and premios; `cocina` cocina, carta and inventario read-only. Assigned views can reduce access, never raise the ceiling.
- Sensitive capabilities must use `can()` and the role ceiling: `equipo`, menu editing, local finances, all/own cash, voids, discounts, cash closing, inventory edit/read, tables, kitchen, printers and logs. Do not gate a capability only by rendering or by an assigned view.
- `mesas_crear` is the explicit exception for salon setup: every authenticated operational session may create sectors and tables inside its resolved branch; it does not grant access to other branches or the ability to intervene in another waiter's tables.
- Use `entryDestination()` for post-login routing and preserve only validated same-branch return paths. Protected operational routes use `AppShell`; `/equipo` uses `saas_mi_rol()` for platform access.
- Before changing authorization, update `src/lib/access.ts`, its tests, `PLATFORM-ROLES.md`, and this contract. Verify TypeScript, the full Vitest suite, build, `git diff --check`, and at least anonymous protected-route redirects. Never add credentials or bypass RLS.

## Prevención de errores repetidos

- Antes de editar o hacer push, sincroniza el estado remoto: `git fetch origin main`, revisa `git log --oneline HEAD..origin/main` y sólo usa `git merge --ff-only origin/main` si la copia local está atrasada. Nunca hagas push a ciegas sobre un `main` que avanzó en GitHub.
- Los nombres de rutas TanStack con `$` deben ir siempre entre comillas en comandos de shell, por ejemplo `git add 'src/routes/c.$sucursal.tsx'`. Sin comillas Bash elimina `$sucursal` y produce un `pathspec` incorrecto.
- Prettier es parte del contrato de ESLint (`eslint-plugin-prettier`) y usa `printWidth: 100`, comillas dobles, punto y coma y `trailingComma: "all"`. Después de modificar TS/TSX/JS ejecuta `pnpm exec prettier --write <archivos-modificados>`, luego `git diff --check` y ESLint sobre exactamente esos archivos antes del commit.
- CI no hace lint global: calcula los archivos JS/TS modificados desde el SHA base y ejecuta ESLint sobre ellos. Reproduce esa validación localmente con `git diff --name-only -z HEAD~1...HEAD -- '*.js' '*.jsx' '*.ts' '*.tsx' '*.mjs' '*.cjs' | xargs -0 --no-run-if-empty ./node_modules/.bin/eslint` (ajusta el SHA base cuando haya varios commits).
- El mínimo previo a push es `pnpm check && pnpm test && pnpm build && pnpm exec prettier --check <archivos-modificados> && git diff --check`. Si el cambio toca seguridad, ejecuta también `node scripts/verify-security-contract.mjs`; si toca Supabase, `node scripts/verify-supabase-layout.mjs` y el smoke check disponible.
- Tras hacer push, comprueba que `git rev-parse HEAD` coincida con `git ls-remote origin refs/heads/main`; después consulta `gh run list --repo beenja74-cloud/bj-resto --branch main --commit <sha>` y no declares el trabajo terminado hasta que el workflow `CI` esté `completed` con `conclusion: success`.
- En migraciones SQL no uses nombres históricos sin comprobarlos. Antes de `CREATE OR REPLACE`, inspecciona firma y existencia en `pg_proc`; verifica que las funciones llamadas por la migración existan y que sus firmas coincidan. Si una migración remota se corrige manualmente, crea inmediatamente una migración versionada equivalente en `supabase/migrations/` y publícala.
- En PL/pgSQL, después de `SELECT INTO v_actor` o cualquier record, comprueba `FOUND` en una rama separada antes de leer `v_actor.campo`; nunca combines `NOT FOUND` con acceso a un campo del record. Para actores administrativos usa variables/valores escalares y deja explícito el fallback de superadmin para evitar `record "v_actor" is not assigned yet`.
- Las consultas de validación Supabase deben limitar lecturas (`LIMIT` explícito), seleccionar sólo las columnas necesarias y probar el contexto real de tenant/sucursal. Una ejecución SQL sin JWT no representa a un superadmin autenticado: no la presentes como prueba de permisos de usuario.
- Las pruebas reversibles de mesas, personal o pagos requieren sesión autenticada del tenant correcto, identificadores QA inequívocos y limpieza confirmada. Si el navegador se congela o falta una precondición, reporta la prueba como no concluyente; no inventes un resultado ni uses datos de otra sucursal.

## Plan de escalamiento modular

- Antes de trabajar en la eliminación del monolito, separación de motores, estado global, sincronización offline o cuellos de botella, lee `docs/PLAN-ESCALAMIENTO-MODULAR.md`.
- Continúa la primera fase pendiente y no bloqueada que corresponda al alcance solicitado. Trabaja por fase o flujo vertical; actualiza allí el estado, pruebas, métricas, commit/PR, riesgos y bloqueos de cada entrega.
- Mantén inicialmente un monorepo y un runtime modular. No propongas microservicios ni bases por tenant sin métricas y límites de dominio que lo justifiquen.
- Nunca uses IDs o scope del cliente como autorización. Mantén verificación tenant/sucursal/rol en servidor y la caja/pagos para una fase posterior con contratos SQL reales, idempotencia y QA autorizado.
