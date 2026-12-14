import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260912020000_clientes_privacidad_consentimientos.sql",
  ),
  "utf8",
);

describe("contrato de privacidad y aislamiento de clientes", () => {
  it("usa unicidad compuesta por sucursal y teléfono", () => {
    expect(migration).toContain("pos_clientes_sucursal_telefono_idx");
    expect(migration).toContain("on conflict (sucursal_id, telefono)");
  });

  it("restringe solicitudes de privacidad al local autorizado", () => {
    expect(migration).toContain("public.pos_ve_sucursal(sucursal_id)");
  });

  it("no exporta campos personales al panel SaaS agregado", () => {
    const metricas = migration.slice(
      migration.indexOf("create or replace function public.saas_clientes_metricas"),
    );
    expect(metricas).not.toMatch(/c\.(nombre|telefono|email|cumpleanos)/i);
    expect(metricas).toContain("count(c.id)");
  });
});
