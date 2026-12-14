# Validación local — 11 de septiembre de 2026

## Resultado

Los contratos de Fase 1, Fase 2, Fase 3 y el guard QA pasan correctamente.

El comando `pnpm check` no ejecuta el script `check` del `package.json` en el entorno pnpm 11 usado para esta revisión; entra en el flujo de comprobación/instalación de pnpm y falla porque el entorno bloquea scripts de dependencias ignorados (`core-js@3.50.0`). Esto no es un error de TypeScript ni del código de la aplicación.

## Comandos reproducibles

Usar el script explícito del proyecto:

```bash
pnpm run check
pnpm build
```

También es válido ejecutar directamente:

```bash
node_modules/.bin/tsc --noEmit
node_modules/.bin/vite build
```

La cadena de contratos usada en la entrega es:

```bash
node scripts/verify-outbox-worker.mjs
node scripts/verify-scale-contract.mjs
node scripts/verify-phase3-contract.mjs
node scripts/verify-qa-regressions.mjs
pnpm run check
pnpm build
```

El verificador del worker valida `verify_jwt: true` en la documentación de despliegue, donde corresponde, en vez de exigir una opción de despliegue dentro del código ejecutable de la Edge Function.
