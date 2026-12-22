import { ESLint } from "eslint";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Prueba automatizada de fronteras (Fase 1): demuestra que la config ESLint
 * real del proyecto bloquea imports prohibidos y permite los válidos.
 * Se ejecuta con `pnpm verify:boundaries` en CI/local además de Vitest.
 */
const root = process.cwd();

async function lintSnippet(code: string, filePath: string) {
  const eslint = new ESLint({
    cwd: root,
    overrideConfigFile: join(root, "eslint.config.js"),
  });
  const results = await eslint.lintText(code, { filePath: join(root, filePath) });
  return results[0];
}

describe("fronteras Fase 1 (lint)", () => {
  it("UI no puede importar módulos server-only", async () => {
    const result = await lintSnippet(
      'import "@/lib/local-agenda.server";\nexport const x = 1;\n',
      "src/components/pos/__boundary_probe__.tsx",
    );
    const messages = result?.messages ?? [];
    expect(messages.some((m) => m.ruleId === "no-restricted-imports")).toBe(true);
  });

  it("un motor no puede importar internals de otro motor", async () => {
    const result = await lintSnippet(
      'import "@/modules/cocina/internal";\nexport const x = 1;\n',
      "src/modules/pedidos/__boundary_probe__.ts",
    );
    const messages = result?.messages ?? [];
    expect(messages.some((m) => m.ruleId === "no-restricted-imports")).toBe(true);
  });

  it("domain/application no puede importar React ni Supabase", async () => {
    const reactResult = await lintSnippet(
      'import React from "react";\nexport const x = React;\n',
      "src/modules/cocina/domain/__boundary_probe__.ts",
    );
    expect((reactResult?.messages ?? []).some((m) => m.ruleId === "no-restricted-imports")).toBe(
      true,
    );
    const supaResult = await lintSnippet(
      'import { supabase } from "@/integrations/supabase/client";\nexport const x = supabase;\n',
      "src/modules/cocina/domain/__boundary_probe__.ts",
    );
    expect((supaResult?.messages ?? []).some((m) => m.ruleId === "no-restricted-imports")).toBe(
      true,
    );
  });

  it("permite imports válidos dentro del mismo motor y contratos", async () => {
    const result = await lintSnippet(
      'import { motorForKind } from "@/contracts/offline";\nexport const x = motorForKind;\n',
      "src/modules/pedidos/__boundary_probe__.ts",
    );
    const messages = result?.messages ?? [];
    expect(messages.some((m) => m.ruleId === "no-restricted-imports")).toBe(false);
  });
});
