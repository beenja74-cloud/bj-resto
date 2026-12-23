import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", ".output", ".vinxi"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "server-only",
              message:
                "TanStack Start does not use the Next.js `server-only` package. Rename the module to `*.server.ts` or mark it with `@tanstack/react-start/server-only`.",
            },
            {
              name: "@/integrations/supabase/client.server",
              message:
                "The service-role Supabase client is server-only. Use the public client from UI code.",
            },
          ],
        },
      ],
      "react-refresh/only-export-components": [
        "warn",
        {
          allowConstantExport: true,
          // APIs utilitarias que viven junto a su componente por diseño.
          // Son exportaciones estables y no contienen estado de Fast Refresh.
          allowExportNames: [
            "badgeVariants",
            "buttonVariants",
            "calcularResumen",
            "deliveryMinutes",
            "enlacesDeSucursal",
            "navigationMenuTriggerStyle",
            "toggleVariants",
            "useAuth",
            "useFormField",
            "useOfflineQueue",
            "useSidebar",
            "whatsappUrl",
          ],
        },
      ],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  {
    files: ["src/modules/garzonaje/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/modules/pedidos/**",
                "@/modules/cocina/**",
                "@/modules/carta/**",
                "@/modules/caja/**",
              ],
              message:
                "Un motor no importa internals de otro; coordina por fachadas/eventos tipados.",
            },
          ],
        },
      ],
    },
  },
  {
    // Fase 1 endurecida: UI (components/routes/modules/ui) nunca importa
    // módulos server-only (`*.server.*`, cliente service-role). La
    // autorización y los datos sensibles se resuelven en servidor.
    files: [
      "src/components/**/*.{ts,tsx}",
      "src/routes/**/*.{ts,tsx}",
      "src/hooks/**/*.{ts,tsx}",
      "src/modules/**/ui/**/*.{ts,tsx}",
    ],
    // Las rutas `api/**` son handlers de servidor: sí pueden importar `*.server.*`.
    ignores: ["src/routes/api/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/integrations/supabase/client.server",
              message: "UI no importa el cliente Supabase server-only (service-role).",
            },
            {
              // Fase 2/8: ya no quedan pantallas sobre el store global. Lee
              // cada dominio desde su motor (`@/modules/<motor>/store`) o la
              // sincronización desde `@/platform/sync/pos-sync`.
              name: "@/store/pos-store",
              importNames: ["usePos"],
              message:
                "UI no usa `usePos`; usa la fachada del motor (useGarzonaje, usePedidos, useCocina, useCarta, useCaja, useInventario, useAdministracion) o usePosSync.",
            },
          ],
          patterns: [
            {
              group: ["@/integrations/supabase/client.server", "**/*.server", "**/*.server.*"],
              message: "UI no importa módulos `*.server.*`; usa RPCs/fachadas públicas.",
            },
            {
              group: ["@/lib/*.server", "@/lib/**/*.server"],
              message: "UI no importa `*.server.*` de lib; la lógica sensible vive en servidor.",
            },
          ],
        },
      ],
    },
  },
  {
    // Fase 1 endurecida: cada motor (pedidos/cocina/carta/caja) no importa
    // internals de otro motor. Garzonaje ya estaba cubierto arriba; se
    // generaliza para que la regla no dependa de un solo motor.
    files: ["src/modules/pedidos/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/modules/garzonaje/**",
                "@/modules/cocina/**",
                "@/modules/carta/**",
                "@/modules/caja/**",
              ],
              message:
                "Pedidos no importa internals de otro motor; coordina por fachadas/eventos tipados.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/modules/cocina/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/modules/garzonaje/**",
                "@/modules/pedidos/**",
                "@/modules/carta/**",
                "@/modules/caja/**",
              ],
              message:
                "Cocina no importa internals de otro motor; coordina por fachadas/eventos tipados.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/modules/carta/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/modules/garzonaje/**",
                "@/modules/pedidos/**",
                "@/modules/cocina/**",
                "@/modules/caja/**",
              ],
              message:
                "Carta no importa internals de otro motor; coordina por fachadas/eventos tipados.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/modules/caja/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/modules/garzonaje/**",
                "@/modules/pedidos/**",
                "@/modules/cocina/**",
                "@/modules/carta/**",
              ],
              message:
                "Caja no importa internals de otro motor; coordina por fachadas/eventos tipados.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/modules/inventario/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/modules/garzonaje/**",
                "@/modules/pedidos/**",
                "@/modules/cocina/**",
                "@/modules/carta/**",
                "@/modules/caja/**",
                "@/modules/administracion/**",
              ],
              message:
                "Inventario no importa internals de otro motor; coordina por fachadas/eventos tipados.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/modules/administracion/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/modules/garzonaje/**",
                "@/modules/pedidos/**",
                "@/modules/cocina/**",
                "@/modules/carta/**",
                "@/modules/caja/**",
                "@/modules/inventario/**",
              ],
              message:
                "Administración no importa internals de otro motor; coordina por fachadas/eventos tipados.",
            },
          ],
        },
      ],
    },
  },
  {
    // Último bloque a propósito: en flat config el último `no-restricted-imports`
    // gana para un archivo, así que domain/application (la frontera más
    // estricta) debe quedar después de las reglas por motor.
    files: ["src/modules/**/domain/**/*.{ts,tsx}", "src/modules/**/application/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "react",
              message: "domain/application no importa React (ui -> application -> domain).",
            },
            {
              name: "zustand",
              message:
                "domain/application no importa Zustand; el estado vive en ui/infrastructure.",
            },
            {
              name: "@/integrations/supabase/client",
              message: "domain/application no importa Supabase; usa puertos de infrastructure.",
            },
            {
              name: "@/store/pos-store",
              message: "domain/application no importa el store monolítico usePos.",
            },
          ],
          patterns: [
            {
              group: ["@/integrations/supabase/*"],
              message: "domain/application no importa clientes Supabase.",
            },
            {
              group: ["**/*.server", "**/*.server.*"],
              message: "domain/application no importa módulos `*.server.*`.",
            },
          ],
        },
      ],
    },
  },
  eslintPluginPrettier,
);
