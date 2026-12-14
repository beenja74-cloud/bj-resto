import { getBranding } from "./branding";

/* ============================================================
 * Boleta y detalle de consumo imprimibles (rollo 80 mm).
 *
 * Se genera HTML autocontenido y se manda a imprimir en un iframe
 * oculto, así la impresión no depende de los estilos de la app ni
 * abre pestañas nuevas (funciona igual en tablet y en caja).
 * ========================================================== */

export interface ReceiptItem {
  qty: number;
  name: string;
  note?: string | null;
  seat?: number | null;
  unitPrice?: number | null;
  total: number;
  /** Hora en que se pidió (sólo se usa en el detalle de consumo). */
  at?: string | null;
}

export interface ReceiptTotals {
  subtotal: number;
  descuento: number;
  propina: number;
  total: number;
  porPersona?: number | null;
  splits?: number | null;
}

export interface ReceiptData {
  kind: "boleta" | "detalle" | "precuenta";
  /** Nombre del local. Si se omite, se usa el branding configurado en Admin. */
  business?: string;
  /** Línea bajo el nombre (dirección, teléfono, RUT). */
  subheader?: string | null;
  /** Logo impreso arriba del nombre. */
  logoUrl?: string | null;
  ticket: string;
  tableCode: string;
  guests?: number | null;
  waiterName?: string | null;
  cashierName?: string | null;
  dateLabel: string;
  receiptNumber?: string | number | null;
  items: ReceiptItem[];
  totals?: ReceiptTotals | null;
  charges?: { method: string; amount: number }[] | null;
  received?: number | null;
  change?: number | null;
  note?: string | null;
  footer?: string | null;
}

const TITLE: Record<ReceiptData["kind"], string> = {
  boleta: "BOLETA DE VENTA",
  detalle: "DETALLE DE CONSUMO",
  precuenta: "PRECUENTA (no válida como boleta)",
};

function clp(value: number): string {
  return `$${Math.round(value).toLocaleString("es-CL")}`;
}

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function itemRows(items: ReceiptItem[], withTime: boolean): string {
  if (items.length === 0)
    return `<tr><td colspan="3" class="c muted">Sin consumo registrado</td></tr>`;
  return items
    .map((i) => {
      const extras: string[] = [];
      if (i.note) extras.push(esc(i.note));
      if (i.seat) extras.push(`comensal ${i.seat}`);
      if (withTime && i.at) extras.push(esc(i.at));
      const unit = i.unitPrice ? `<span class="muted"> (${clp(i.unitPrice)} c/u)</span>` : "";
      return `<tr>
        <td class="qty">${i.qty}×</td>
        <td>${esc(i.name)}${unit}${extras.length ? `<div class="note">${extras.join(" · ")}</div>` : ""}</td>
        <td class="r">${clp(i.total)}</td>
      </tr>`;
    })
    .join("");
}

/**
 * IVA chileno. Los precios de la carta ya lo incluyen, así que la boleta sólo
 * lo muestra desglosado: la propina no paga IVA, por eso se descuenta antes.
 */
export const IVA_PCT = 19;

export function desgloseIva(t: ReceiptTotals): { base: number; neto: number; iva: number } {
  const base = Math.max(0, Math.round(t.total - (t.propina || 0)));
  const neto = Math.round(base / (1 + IVA_PCT / 100));
  return { base, neto, iva: base - neto };
}

function totalsBlock(d: ReceiptData): string {
  const t = d.totals;
  if (!t) return "";

  const rows: string[] = [`<div class="row"><span>Subtotal</span><b>${clp(t.subtotal)}</b></div>`];
  if (t.descuento > 0)
    rows.push(`<div class="row"><span>Descuento</span><b>−${clp(t.descuento)}</b></div>`);
  const iva = desgloseIva(t);
  rows.push(
    `<div class="row"><span>Neto</span><b>${clp(iva.neto)}</b></div>`,
    `<div class="row"><span>IVA incl. (${IVA_PCT}%)</span><b>${clp(iva.iva)}</b></div>`,
  );
  if (t.propina > 0)
    rows.push(`<div class="row"><span>Propina</span><b>${clp(t.propina)}</b></div>`);
  rows.push(`<div class="row total"><span>TOTAL</span><b>${clp(t.total)}</b></div>`);

  if (t.splits && t.splits > 1 && t.porPersona)
    rows.push(
      `<div class="row"><span>Dividido en ${t.splits}</span><b>${clp(t.porPersona)} c/u</b></div>`,
    );
  return `<div class="totals">${rows.join("")}</div>`;
}

function paymentBlock(d: ReceiptData): string {
  const parts: string[] = [];
  if (d.charges && d.charges.length) {
    parts.push(
      `<div class="sub">Forma de pago</div>`,
      ...d.charges.map(
        (c) => `<div class="row"><span>${esc(c.method)}</span><b>${clp(c.amount)}</b></div>`,
      ),
    );
  }
  if (d.received != null && d.received > 0)
    parts.push(`<div class="row"><span>Recibido</span><b>${clp(d.received)}</b></div>`);
  if (d.change != null && d.change > 0)
    parts.push(`<div class="row"><span>Vuelto</span><b>${clp(d.change)}</b></div>`);
  return parts.length ? `<div class="totals">${parts.join("")}</div>` : "";
}

export function buildReceiptHtml(input: ReceiptData): string {
  // El branding del local manda: nombre, logo, bajada y despedida.
  const brand = getBranding();
  const d: ReceiptData = {
    ...input,
    business: input.business || brand.business,
    subheader: input.subheader ?? (brand.subheader || null),
    logoUrl: input.logoUrl ?? (brand.logoUrl || null),
    footer: input.footer ?? (brand.footer || null),
  };
  const meta = [
    `Mesa ${esc(d.tableCode)}`,
    `Ticket ${esc(d.ticket)}`,
    d.guests ? `${d.guests} comensal(es)` : "",
    d.waiterName ? `Garzón: ${esc(d.waiterName)}` : "",
    d.cashierName ? `Cajero: ${esc(d.cashierName)}` : "",
    d.receiptNumber ? `N° ${esc(d.receiptNumber)}` : "",
  ].filter(Boolean);

  return `<!doctype html><html lang="es"><head><meta charset="utf-8" />
<title>${esc(TITLE[d.kind])} ${esc(d.ticket)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  * { box-sizing: border-box; }
  body { font-family: "Menlo", "Consolas", monospace; font-size: 12px; color: #111; margin: 0; width: 72mm; }
  .logo { max-width: 46mm; max-height: 22mm; object-fit: contain; margin: 0 auto 4px; display: block; }
  h1 { font-size: 14px; margin: 0 0 2px; text-align: center; letter-spacing: .5px; }
  .kind { text-align: center; font-size: 11px; font-weight: 700; letter-spacing: 1px; margin-bottom: 6px; }
  .meta { font-size: 10px; line-height: 1.45; margin-bottom: 6px; }
  hr { border: 0; border-top: 1px dashed #111; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { vertical-align: top; padding: 2px 0; font-size: 11px; }
  td.qty { width: 26px; }
  td.r, .r { text-align: right; white-space: nowrap; }
  .c { text-align: center; }
  .muted { color: #666; font-size: 10px; }
  .note { color: #555; font-size: 10px; }
  .totals { margin-top: 6px; border-top: 1px dashed #111; padding-top: 4px; }
  .row { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; padding: 1px 0; }
  .row.total { font-size: 14px; border-top: 1px solid #111; margin-top: 4px; padding-top: 4px; }
  .sub { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .8px; margin-top: 4px; }
  footer { margin-top: 8px; text-align: center; font-size: 10px; color: #444; }
</style></head><body>
  ${d.logoUrl ? `<div class="c"><img class="logo" src="${esc(d.logoUrl)}" alt="" /></div>` : ""}
  <h1>${esc(d.business)}</h1>
  ${d.subheader ? `<div class="c muted">${esc(d.subheader)}</div>` : ""}
  <div class="kind">${esc(TITLE[d.kind])}</div>
  <div class="meta">${esc(d.dateLabel)}<br />${meta.join("<br />")}</div>
  <hr />
  <table><tbody>${itemRows(d.items, d.kind !== "boleta")}</tbody></table>
  ${totalsBlock(d)}
  ${d.kind === "boleta" ? paymentBlock(d) : ""}
  ${d.note ? `<div class="muted" style="margin-top:6px">Nota: ${esc(d.note)}</div>` : ""}
  <footer>${esc(d.footer || "¡Gracias por tu visita!")}</footer>
</body></html>`;
}

const PRINT_ROOT_ID = "pos-print-root";

/**
 * Reescribe el CSS del documento imprimible para que sólo aplique dentro del
 * contenedor de impresión (evita que toque los estilos de la app).
 */
function scopeCss(css: string, scope: string): string {
  return css.replace(/(^|})\s*([^{}@]+)\s*{/g, (_m, close: string, selector: string) => {
    const scoped = selector
      .split(",")
      .map((sel) => {
        const s = sel.trim();
        if (!s) return s;
        if (s === "body" || s === "html" || s === "*") return scope;
        return `${scope} ${s}`;
      })
      .filter(Boolean)
      .join(", ");
    return `${close} ${scoped} {`;
  });
}

/**
 * Imprime un HTML autocontenido montándolo en un contenedor propio del
 * documento. Con `@media print` se oculta el resto de la app, así la impresora
 * recibe sólo el ticket y nunca la pantalla completa (los iframes ocultos
 * fallaban en varios navegadores e imprimían toda la interfaz).
 */
export function printHtml(html: string): void {
  if (typeof document === "undefined") return;

  document.getElementById(PRINT_ROOT_ID)?.remove();

  const parsed = new DOMParser().parseFromString(html, "text/html");
  const css = Array.from(parsed.querySelectorAll("style"))
    .map((s) => s.textContent ?? "")
    .join("\n");
  const pageRules = css.match(/@page[^}]*}/g)?.join("\n") ?? "";
  const body = parsed.body.innerHTML;

  const root = document.createElement("div");
  root.id = PRINT_ROOT_ID;
  root.setAttribute("aria-hidden", "true");
  root.innerHTML = `<style>${pageRules}\n${scopeCss(css.replace(/@page[^}]*}/g, ""), `#${PRINT_ROOT_ID}`)}</style>${body}`;
  document.body.appendChild(root);

  const cleanup = () => {
    window.removeEventListener("afterprint", cleanup);
    document.getElementById(PRINT_ROOT_ID)?.remove();
  };
  window.addEventListener("afterprint", cleanup);

  window.setTimeout(() => {
    try {
      window.print();
    } finally {
      // Respaldo por si el navegador no dispara afterprint (Safari/iOS).
      window.setTimeout(cleanup, 1500);
    }
  }, 80);
}

export function printReceipt(data: ReceiptData): void {
  printHtml(buildReceiptHtml(data));
}

export function receiptDateLabel(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/* ============================================================
 * Boleta para compartir (AirDrop, Bluetooth, WhatsApp, correo…).
 * Se arma una versión en texto del mismo ticket y se entrega al
 * menú nativo de compartir del dispositivo. Si el navegador no
 * lo soporta, se descarga el archivo para enviarlo a mano.
 * ========================================================== */

/** Versión en texto plano del ticket (80 mm, monoespaciada). */
export function buildReceiptText(input: ReceiptData): string {
  const brand = getBranding();
  const d: ReceiptData = {
    ...input,
    business: input.business || brand.business,
    subheader: input.subheader ?? (brand.subheader || null),
    footer: input.footer ?? (brand.footer || null),
  };
  const W = 32;
  const line = (l: string, r: string) =>
    `${l}${" ".repeat(Math.max(1, W - l.length - r.length))}${r}`;
  const out: string[] = [];
  const center = (t: string) => t.padStart(Math.floor((W + t.length) / 2)).slice(0, W);
  out.push(center(String(d.business)));
  if (d.subheader) out.push(center(d.subheader));
  out.push(center(TITLE[d.kind]));
  out.push("-".repeat(W));
  out.push(d.dateLabel);
  out.push(`Mesa ${d.tableCode} · Ticket ${d.ticket}`);
  if (d.guests) out.push(`${d.guests} comensal(es)`);
  if (d.waiterName) out.push(`Garzón: ${d.waiterName}`);
  if (d.receiptNumber) out.push(`N° ${d.receiptNumber}`);
  out.push("-".repeat(W));
  if (d.items.length === 0) out.push("Sin consumo registrado");
  for (const i of d.items) {
    out.push(line(`${i.qty}x ${i.name}`.slice(0, 24), clp(i.total)));
    const extra = [i.note, i.seat ? `comensal ${i.seat}` : ""].filter(Boolean).join(" · ");
    if (extra) out.push(`   ${extra}`);
  }
  const t = d.totals;
  if (t) {
    out.push("-".repeat(W));
    out.push(line("Subtotal", clp(t.subtotal)));
    if (t.descuento > 0) out.push(line("Descuento", `-${clp(t.descuento)}`));
    const iva = desgloseIva(t);
    out.push(line("Neto", clp(iva.neto)));
    out.push(line(`IVA incl. (${IVA_PCT}%)`, clp(iva.iva)));
    if (t.propina > 0) out.push(line("Propina", clp(t.propina)));
    out.push(line("TOTAL", clp(t.total)));

    if (t.splits && t.splits > 1 && t.porPersona)
      out.push(line(`Dividido en ${t.splits}`, `${clp(t.porPersona)} c/u`));
  }
  if (d.kind === "boleta") {
    for (const c of d.charges ?? []) out.push(line(c.method, clp(c.amount)));
    if (d.received) out.push(line("Recibido", clp(d.received)));
    if (d.change) out.push(line("Vuelto", clp(d.change)));
  }
  if (d.note) out.push(`Nota: ${d.note}`);
  out.push("-".repeat(W));
  out.push(center(d.footer || "¡Gracias por tu visita!"));
  return out.join("\n");
}

/**
 * Abre el menú nativo para enviar la boleta (AirDrop, Bluetooth, correo,
 * mensajería). Devuelve cómo se resolvió para poder avisar al usuario.
 */
export async function shareReceipt(
  data: ReceiptData,
): Promise<"compartido" | "cancelado" | "descargado"> {
  const text = buildReceiptText(data);
  const name = `${data.kind}-${String(data.ticket).replace(/[^\w.-]+/g, "")}.txt`;
  const title = `${TITLE[data.kind]} ${data.ticket}`;

  const nav = typeof navigator !== "undefined" ? (navigator as Navigator) : null;
  if (nav?.share) {
    try {
      const file = new File([text], name, { type: "text/plain" });
      if (nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title });
      } else {
        await nav.share({ title, text });
      }
      return "compartido";
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return "cancelado";
      // Sin permiso o sin destinos: se cae al archivo descargable.
    }
  }

  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "descargado";
}
