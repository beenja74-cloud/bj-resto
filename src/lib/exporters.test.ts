import { describe, expect, it } from "vitest";
import { csvBody, csvCell, csvDocument } from "@/lib/exporters";

describe("csvCell", () => {
  it("deja el texto simple tal cual", () => {
    expect(csvCell("Lomo saltado")).toBe("Lomo saltado");
  });

  it("conserva los acentos", () => {
    expect(csvCell("Ñoquis con crema · jalapeño")).toBe("Ñoquis con crema · jalapeño");
  });

  it("escapa las comillas dobles y encierra la celda", () => {
    expect(csvCell('Pizza "grande"')).toBe('"Pizza ""grande"""');
  });

  it("encierra celdas con coma, punto y coma o salto de línea", () => {
    expect(csvCell("uno,dos")).toBe('"uno,dos"');
    expect(csvCell("uno;dos")).toBe('"uno;dos"');
    expect(csvCell("linea1\nlinea2")).toBe('"linea1\nlinea2"');
  });

  it("deja vacía la celda nula o ausente", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });

  it("mantiene los números como números", () => {
    expect(csvCell(12990)).toBe("12990");
    expect(csvCell(0)).toBe("0");
    expect(csvCell(-1500)).toBe("-1500");
  });

  it("no escribe basura si el número no es válido", () => {
    expect(csvCell(Number.NaN)).toBe("");
    expect(csvCell(Number.POSITIVE_INFINITY)).toBe("");
  });

  it("neutraliza los textos que Excel abriría como fórmula", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("+34600000000")).toBe("'+34600000000");
    expect(csvCell("-1 descuento")).toBe("'-1 descuento");
    expect(csvCell("@usuario")).toBe("'@usuario");
  });

  it("neutraliza y escapa a la vez cuando hace falta", () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
  });
});

describe("csvBody", () => {
  it("une filas con salto de línea de Windows", () => {
    expect(
      csvBody([
        ["Producto", "Total"],
        ["Café", 2500],
      ]),
    ).toBe("Producto,Total\r\nCafé,2500");
  });
});

describe("csvDocument", () => {
  it("una sola sección va sin título", () => {
    expect(csvDocument([{ name: "Resumen", rows: [["a", 1]] }])).toBe("a,1");
  });

  it("varias secciones llevan su título y una línea en blanco entre ellas", () => {
    expect(
      csvDocument([
        { name: "Resumen", rows: [["Total", 100]] },
        { name: "Cobros", rows: [["Efectivo", 60]] },
      ]),
    ).toBe("Resumen\r\nTotal,100\r\n\r\nCobros\r\nEfectivo,60");
  });
});
