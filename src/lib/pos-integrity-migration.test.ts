import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../supabase/migrations/20261222150000_pos_integrity_tips.sql", import.meta.url),
  "utf8",
);

describe("integridad de líneas y checkout POS", () => {
  it("conserva anulaciones como evidencia y nunca borra la línea original", () => {
    expect(migration).toContain("annulled_at");
    expect(migration).toContain("order_line_removals_line_idx");
    expect(migration).toContain("set annulled_at = now()");
    expect(migration.toLowerCase()).not.toContain("delete from public.order_lines");
  });

  it("impide anular productos entregados y cobra sólo líneas activas", () => {
    expect(migration).toContain("PRODUCTO_ENTREGADO_NO_ANULABLE");
    expect(migration).toContain("and ol.annulled_at is null");
    expect(migration).toContain("for update");
  });

  it("mantiene propina sin garzón y valida medios de pago en servidor", () => {
    expect(migration).not.toContain("PROPINA_SIN_GARZON");
    expect(migration).toContain("v_tip := greatest(0, coalesce(p_tip, 0))");
    expect(migration).toContain("p_method not in");
    expect(migration).toContain("Medio de pago inválido");
    expect(migration).toContain("Monto de medio inválido");
  });
});

describe("identidad visual interna", () => {
  it("usa el isotipo BJresto como fallback del logo de operación", () => {
    const logo = readFileSync(
      new URL("../components/pos/LogoServicio.tsx", import.meta.url),
      "utf8",
    );
    expect(logo).toContain("BJRESTO_SAAS_ISOTIPO_URL");
    expect(logo).not.toContain("LEGACY_CORPORATE_LOGO_URL");
  });
});
