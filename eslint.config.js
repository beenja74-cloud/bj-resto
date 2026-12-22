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
    // Fronteras de motores (PLAN-ESCALAMIENTO-MODULAR Fase 1): domain/application
    // no importa infraestructura; UI de un motor no importa internals de otro.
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
          ],
        },
      ],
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
  eslintPluginPrettier,
);
