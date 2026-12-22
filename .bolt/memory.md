# Project memory

## Product intent & audience

- Project uses Vite (v8.1.5) as its build/dev tooling on a Vite + React stack.

## Brand personality & voice

- (none inferred yet)

## Visual design & UX direction

- (none inferred yet)

## Decisions, constraints & rationale

- Workspace config was missing a required field, which broke dependency installation; fixed in config rather than working around it.
- Dependencies must be installed before dev server start — Vite was already declared but node_modules had never been populated.

## Open questions & assumptions

- No product, audience, or design context established yet; project appears to be at tooling/setup stage.
- Assumed fixing the workspace config directly is preferable to restructuring the workspace.
