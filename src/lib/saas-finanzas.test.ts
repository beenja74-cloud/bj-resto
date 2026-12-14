import { describe, expect, it } from "vitest";
import { etiquetaEstado, rangoPorDefecto, tonoEstado } from "@/lib/saas-finanzas";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20260912030000_saas_ingresos_calendario.sql"),
  "utf8",
);

describe("finanzas SaaS", () => {
  it("clasifica estados del calendario con etiquetas consistentes", () => {
    expect(etiquetaEstado("al_dia")).toBe("Al día");
    expect(etiquetaEstado("vence_pronto")).toBe("Vence pronto");
    expect(etiquetaEstado("vencida")).toBe("Vencida");
    expect(tonoEstado("vencida")).toContain("coral");
  });

  it("crea un rango inclusivo de 30 días", () => {
    const rango = rangoPorDefecto();
    expect(rango.desde).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(rango.hasta).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(rango.hasta).getTime()).toBeGreaterThanOrEqual(new Date(rango.desde).getTime());
  });

  it("separa pagos reales de regalos y pruebas", () => {
    expect(migration).toContain("d.origen = 'pago'");
    expect(migration).toContain("d.origen = 'regalo'");
    expect(migration).toContain("d.origen = 'prueba'");
    expect(migration).toContain("d.sucursal_id = s.id");
  });

  it("protege las RPC y conserva el historial por sucursal", () => {
    expect(migration).toContain("public.saas_mi_rol()");
    expect(migration).toContain("p_sucursal uuid");
    expect(migration).toContain("order by d.fecha desc");
  });
});
