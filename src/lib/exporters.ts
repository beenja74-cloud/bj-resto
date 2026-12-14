/* ============================================================
 * Exportación de reportes: CSV y PDF
 * Las librerías del PDF se cargan de forma dinámica (sólo en el navegador).
 *
 * El CSV se arma a mano, sin dependencias: se abre en Excel, Numbers y Google
 * Sheets, respeta acentos y neutraliza fórmulas, porque los reportes llevan
 * nombres de platos, notas del personal y datos de comensales.
 * ========================================================== */

export interface SheetSpec {
  name: string;
  rows: (string | number | null)[][];
}

/** Valores que Excel interpretaría como fórmula si abren la celda. */
const ARRANQUE_PELIGROSO = /^[=+\-@\t\r]/;

/** Convierte una celda en texto CSV seguro. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  // Un valor que empieza con = + - @ se abriría como fórmula: se antepone un
  // apóstrofo para que Excel lo trate como texto.
  const texto = ARRANQUE_PELIGROSO.test(value) ? `'${value}` : value;
  return /["\n\r,;]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}

/** Arma el contenido de un CSV (sin BOM) a partir de filas. */
export function csvBody(rows: (string | number | null)[][]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

/**
 * Texto completo de un reporte: si trae varias secciones, van una debajo de
 * otra con su título, separadas por una línea en blanco.
 */
export function csvDocument(sheets: SheetSpec[]): string {
  const partes = sheets.map((sheet) =>
    sheets.length > 1 ? `${csvCell(sheet.name)}\r\n${csvBody(sheet.rows)}` : csvBody(sheet.rows),
  );
  return partes.join("\r\n\r\n");
}

/** Descarga un CSV con una o varias secciones. Los acentos van con BOM UTF-8. */
export async function exportCsv(fileName: string, sheets: SheetSpec[]): Promise<void> {
  const texto = `\uFEFF${csvDocument(sheets)}\r\n`;
  const blob = new Blob([texto], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName.endsWith(".csv") ? fileName : `${fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface PdfTable {
  title?: string;
  head: string[];
  body: (string | number)[][];
}

export interface PdfSpec {
  fileName: string;
  title: string;
  subtitle?: string;
  meta?: [string, string][];
  tables: PdfTable[];
  footer?: string;
}

/** Genera y descarga un PDF imprimible (comprobante de corte / reporte). */
export async function exportPdf(spec: PdfSpec): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  let y = margin;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(spec.title, margin, y);
  y += 18;

  if (spec.subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(spec.subtitle, margin, y);
    y += 16;
  }

  if (spec.meta?.length) {
    autoTable(doc, {
      startY: y,
      theme: "plain",
      styles: { fontSize: 9, cellPadding: 2 },
      body: spec.meta.map(([k, v]) => [k, v]),
      columnStyles: { 0: { fontStyle: "bold", cellWidth: 150 } },
      margin: { left: margin, right: margin },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
  }

  for (const table of spec.tables) {
    if (table.title) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(table.title, margin, y);
      y += 10;
    }
    autoTable(doc, {
      startY: y,
      head: [table.head],
      body: table.body.map((r) => r.map((c) => String(c))),
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: [24, 24, 24], textColor: 255 },
      margin: { left: margin, right: margin },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  }

  if (spec.footer) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(spec.footer, margin, doc.internal.pageSize.getHeight() - 24);
  }

  doc.save(spec.fileName.endsWith(".pdf") ? spec.fileName : `${spec.fileName}.pdf`);
}
