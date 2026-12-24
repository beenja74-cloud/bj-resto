import { describe, expect, it, vi } from "vitest";
import { DEFAULT_PROFILE, pickProfile, printTextDocVia, type PrinterProfile } from "@/lib/printers";
import { printHtml } from "@/lib/receipt";

vi.mock("@/lib/receipt", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/receipt")>();
  return { ...actual, printHtml: vi.fn() };
});

function profile(id: string, roles: PrinterProfile["roles"]): PrinterProfile {
  return { ...DEFAULT_PROFILE, id, roles };
}

describe("pickProfile", () => {
  it("selecciona sólo el perfil que declara el rol de la comanda", () => {
    const cocina = profile("cocina", ["comanda_cocina"]);
    const barra = profile("barra", ["comanda_barra"]);

    expect(pickProfile([cocina, barra], "comanda_barra", false)).toBe(barra);
    expect(pickProfile([cocina, barra], "comanda_cocina", false)).toBe(cocina);
  });

  it("no usa otra impresora cuando falta el rol requerido en selección estricta", () => {
    const cocina = profile("cocina", ["comanda_cocina"]);
    const caja = profile("caja", ["boleta"]);

    expect(pickProfile([cocina, caja], "comanda_barra", false)).toBeNull();
  });

  it("conserva el fallback histórico cuando la llamada lo permite", () => {
    const navegador = profile("navegador", ["boleta"]);
    navegador.transport = "navegador";

    expect(pickProfile([navegador], "reporte")).toBe(navegador);
  });

  it("ignora perfiles inactivos incluso si declaran el rol solicitado", () => {
    const cocina = profile("cocina", ["comanda_cocina"]);
    cocina.active = false;

    expect(pickProfile([cocina], "comanda_cocina", false)).toBeNull();
  });

  it("permite suprimir el diálogo del navegador si falla el transporte de una comanda", async () => {
    const unsupported = profile("unsupported", ["comanda_barra"]);
    unsupported.transport = "unsupported" as PrinterProfile["transport"];
    const result = await printTextDocVia(
      unsupported,
      {
        title: "COMANDA BARRA",
        lines: [],
      },
      false,
    );

    expect(result.ok).toBe(false);
    expect(printHtml).not.toHaveBeenCalled();
  });
});
