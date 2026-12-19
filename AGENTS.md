<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Resolve public startup branding through a root loader and a public server function before SSR, then reuse that snapshot during hydration; this prevents cached/default/global styles from flashing sequentially without touching the external database.
- Keep branding normalization and CSS calculation browser-safe with lazy browser-client imports; SSR must use the same validated palette and typography as interactive updates.
- Only operational and staff-entry routes inherit a stored branch into the URL; public and global-management destinations keep their own URLs so shared links cannot carry a previous restaurant's context.
- Connection health probes share in-flight work and short-lived results, with bounded exponential recovery delays; operational polling is not a database keep-alive scheduler.

- Centralize entry destinations and session continuation URLs in entry-routing; preserve return screens through access selection, but branch hints never override verified staff assignments.
- Use SessionControls for workplace exits: pause live subscriptions, block pending offline operations, clear private query state, and reload before changing branches.
- Reverify chief assignments when selecting a workplace and resolve the target role without cached authorization; this prevents revoked access and previous-branch state from carrying into a switch.
- Generate the offline worker into .output/public with no HTML fallback; register only through offline-app and refuse preview/dev/iframe contexts, because cached app shells must never mask editor changes.
- Use content-hashed client assets for offline deployment and one public manifest without changing installed start_url; this keeps asset revisions safe on Lovable hosting.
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
