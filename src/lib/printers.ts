/* ============================================================
 * Impresoras térmicas: perfiles, transportes y ruteo de documentos.
 *
 * Transportes soportados:
 *  · navegador → diálogo de impresión del sistema (HTML, iframe oculto)
 *  · red       → ESC/POS a una impresora IP (puerto 9100) a través de un
 *                puente HTTP local, o directo si la impresora expone HTTP
 *  · bluetooth → Web Bluetooth (impresoras portátiles 58 mm)
 *  · usb       → WebUSB (impresora conectada al equipo de caja)
 * ========================================================== */

/// <reference types="web-bluetooth" />
/// <reference types="w3c-web-usb" />

import { EscPos, chunk, toBase64 } from "@/lib/escpos";
import { buildReceiptHtml, printHtml, type ReceiptData } from "@/lib/receipt";
import { sendNetworkPrint } from "@/lib/network-print";
import { readPrintPairing } from "@/lib/print-pairing";

export type Transport = "navegador" | "red" | "bluetooth" | "usb";

export type DocKind =
  "boleta" | "precuenta" | "detalle" | "comanda_cocina" | "comanda_barra" | "corte" | "reporte";

export const DOC_LABEL: Record<DocKind, string> = {
  boleta: "Boleta de venta",
  precuenta: "Precuenta",
  detalle: "Detalle de consumo",
  comanda_cocina: "Comanda cocina",
  comanda_barra: "Comanda barra",
  corte: "Corte de caja",
  reporte: "Reporte financiero",
};

export const DOC_KINDS = Object.keys(DOC_LABEL) as DocKind[];

export const TRANSPORT_LABEL: Record<Transport, string> = {
  navegador: "Navegador (diálogo de impresión)",
  red: "Red / IP (ESC-POS)",
  bluetooth: "Bluetooth (Web Bluetooth)",
  usb: "USB (WebUSB)",
};

export interface PrinterProfile {
  id: string;
  name: string;
  transport: Transport;
  roles: DocKind[];
  host: string | null;
  port: number;
  bridgeUrl: string | null;
  deviceName: string | null;
  serviceUuid: string | null;
  charUuid: string | null;
  paperWidth: 58 | 80;
  charsLine: number;
  codepage: string;
  copies: number;
  cut: boolean;
  openDrawer: boolean;
  beep: boolean;
  autoPrint: boolean;
  header: string | null;
  footer: string | null;
  logoUrl: string | null;
  active: boolean;
  sort: number;
}

export const DEFAULT_PROFILE: Omit<PrinterProfile, "id"> = {
  name: "Nueva impresora",
  transport: "red",
  roles: ["boleta"],
  host: "192.168.1.100",
  port: 9100,
  bridgeUrl: null,
  deviceName: null,
  serviceUuid: "000018f0-0000-1000-8000-00805f9b34fb",
  charUuid: "00002af1-0000-1000-8000-00805f9b34fb",
  paperWidth: 80,
  charsLine: 48,
  codepage: "CP850",
  copies: 1,
  cut: true,
  openDrawer: false,
  beep: false,
  autoPrint: false,
  header: null,
  footer: null,
  logoUrl: null,
  active: true,
  sort: 0,
};

export function charsFor(width: 58 | 80): number {
  return width === 58 ? 32 : 48;
}

/* ------------------------------------------------------- transportes */

/** Dispositivos bluetooth/usb ya emparejados en esta sesión del navegador. */
const btCache = new Map<string, BluetoothRemoteGATTCharacteristic>();
const usbCache = new Map<string, USBDevice>();

export function bluetoothSupported(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
}

export function usbSupported(): boolean {
  return typeof navigator !== "undefined" && "usb" in navigator;
}

/** Empareja (o reutiliza) la impresora bluetooth del perfil. */
export async function connectBluetooth(
  profile: PrinterProfile,
): Promise<BluetoothRemoteGATTCharacteristic> {
  const cached = btCache.get(profile.id);
  if (cached?.service.device.gatt?.connected) return cached;
  if (!bluetoothSupported())
    throw new Error(
      "Este navegador no soporta Bluetooth. Usa Chrome/Edge en Android o escritorio.",
    );

  const service = (profile.serviceUuid ?? DEFAULT_PROFILE.serviceUuid)?.toLowerCase();
  if (!service) throw new Error("Configura el servicio Bluetooth de la impresora.");
  const device = await navigator.bluetooth.requestDevice({
    filters: profile.deviceName ? [{ name: profile.deviceName }] : [{ services: [service] }],
    optionalServices: [service],
  });
  if (!device.gatt) throw new Error("La impresora no dispone de conexión Bluetooth compatible.");
  const gatt = await device.gatt.connect();
  const svc = await gatt.getPrimaryService(service);
  const chars = await svc.getCharacteristics();
  const target =
    chars.find((c) => c.uuid === (profile.charUuid ?? "").toLowerCase()) ??
    chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
  if (!target) throw new Error("La impresora no expone una característica de escritura.");
  btCache.set(profile.id, target);
  return target;
}

async function sendBluetooth(profile: PrinterProfile, data: Uint8Array) {
  const characteristic = await connectBluetooth(profile);
  // Los módulos BLE de estas impresoras aceptan paquetes de ~180 bytes.
  for (const part of chunk(data, 180)) {
    const buf = part.slice().buffer as ArrayBuffer;
    if (characteristic.properties.writeWithoutResponse)
      await characteristic.writeValueWithoutResponse(buf);
    else await characteristic.writeValue(buf);
    await new Promise((r) => setTimeout(r, 20));
  }
}

export async function connectUsb(profile: PrinterProfile): Promise<USBDevice> {
  const cached = usbCache.get(profile.id);
  if (cached?.opened) return cached;
  if (!usbSupported()) throw new Error("Este navegador no soporta WebUSB (usa Chrome o Edge).");
  const device = await navigator.usb.requestDevice({ filters: [{ classCode: 7 }] });
  await device.open();
  if (!device.configuration) await device.selectConfiguration(1);
  const iface = device.configuration?.interfaces.find((i) =>
    i.alternate.endpoints.some((e) => e.direction === "out"),
  );
  if (!iface) throw new Error("La impresora no expone una salida USB compatible.");
  await device.claimInterface(iface.interfaceNumber);
  usbCache.set(profile.id, device);
  return device;
}

async function sendUsb(profile: PrinterProfile, data: Uint8Array) {
  const device = await connectUsb(profile);
  const iface = device.configuration?.interfaces.find((i) =>
    i.alternate.endpoints.some((e) => e.direction === "out"),
  );
  const endpoint = iface?.alternate.endpoints.find((e) => e.direction === "out");
  if (!endpoint) throw new Error("No encontramos la salida USB de la impresora.");
  await device.transferOut(endpoint.endpointNumber, data as unknown as BufferSource);
}

/**
 * Impresora de red. El navegador no abre sockets TCP: se envía el ESC/POS a
 * un puente HTTP local (por ejemplo un mini servidor en la caja o un
 * conversor Wi-Fi que expone HTTPS). Nunca se hace HTTP al puerto TCP 9100.
 */
async function sendNetwork(profile: PrinterProfile, data: Uint8Array) {
  await sendNetworkPrint({
    bridgeUrl: profile.bridgeUrl,
    token: readPrintPairing(),
    host: profile.host,
    port: profile.port,
    data: toBase64(data),
  });
}

export async function sendRaw(profile: PrinterProfile, data: Uint8Array): Promise<void> {
  if (profile.transport === "bluetooth") return sendBluetooth(profile, data);
  if (profile.transport === "usb") return sendUsb(profile, data);
  if (profile.transport === "red") return sendNetwork(profile, data);
  throw new Error("El perfil usa el diálogo del navegador, no ESC/POS.");
}

/* --------------------------------------------------- documentos ESC/POS */

function clp(n: number): string {
  return `$${Math.round(n).toLocaleString("es-CL")}`;
}

export function receiptToEscPos(profile: PrinterProfile, d: ReceiptData): Uint8Array {
  const p = new EscPos({ charsPerLine: profile.charsLine, codepage: profile.codepage });
  p.align("center").bold(true).size(2, 2).line(d.business).size(1, 1);
  if (profile.header) p.line(profile.header);
  p.bold(false)
    .line(
      d.kind === "boleta"
        ? "BOLETA DE VENTA"
        : d.kind === "precuenta"
          ? "PRECUENTA (no válida como boleta)"
          : "DETALLE DE CONSUMO",
    )
    .align("left")
    .rule();

  p.line(d.dateLabel);
  p.line(`Mesa ${d.tableCode}   Ticket ${d.ticket}`);
  if (d.receiptNumber) p.line(`Boleta N° ${d.receiptNumber}`);
  if (d.guests) p.line(`Comensales: ${d.guests}`);
  if (d.waiterName) p.line(`Garzón: ${d.waiterName}`);
  if (d.cashierName) p.line(`Cajero: ${d.cashierName}`);
  p.rule();

  for (const i of d.items) {
    p.item(i.qty, i.name, clp(i.total));
    const extras = [i.note, i.seat ? `comensal ${i.seat}` : null].filter(Boolean).join(" · ");
    if (extras) p.line(`   ${extras}`);
  }
  p.rule();

  if (d.totals) {
    p.columns("Subtotal", clp(d.totals.subtotal));
    if (d.totals.descuento > 0) p.columns("Descuento", `-${clp(d.totals.descuento)}`);
    if (d.totals.propina > 0) p.columns("Propina", clp(d.totals.propina));
    p.bold(true).size(1, 2).columns("TOTAL", clp(d.totals.total)).size(1, 1).bold(false);
    if (d.totals.splits && d.totals.splits > 1 && d.totals.porPersona)
      p.columns(`Dividido en ${d.totals.splits}`, `${clp(d.totals.porPersona)} c/u`);
  }

  if (d.kind === "boleta") {
    if (d.charges?.length) {
      p.rule();
      for (const c of d.charges) p.columns(c.method, clp(c.amount));
    }
    if (d.received) p.columns("Recibido", clp(d.received));
    if (d.change) p.columns("Vuelto", clp(d.change));
  }

  if (d.note) p.line(`Nota: ${d.note}`);
  p.feed(1)
    .align("center")
    .line(profile.footer ?? d.footer ?? "¡Gracias por tu visita!");
  if (profile.openDrawer && d.kind === "boleta") p.drawer();
  if (profile.beep) p.beep();
  if (profile.cut) p.cut();
  else p.feed(4);
  return p.build();
}

/** Documento libre (corte de caja, reporte financiero, comandas). */
export interface TextDoc {
  title: string;
  subtitle?: string | null;
  lines: Array<
    | { type: "text"; value: string }
    | { type: "row"; left: string; right: string }
    | { type: "rule" }
    | { type: "big"; left: string; right: string }
  >;
  footer?: string | null;
}

export function textDocToEscPos(profile: PrinterProfile, doc: TextDoc): Uint8Array {
  const p = new EscPos({ charsPerLine: profile.charsLine, codepage: profile.codepage });
  p.align("center").bold(true).size(1, 2).line(doc.title).size(1, 1).bold(false);
  if (doc.subtitle) p.line(doc.subtitle);
  p.align("left").rule();
  for (const l of doc.lines) {
    if (l.type === "rule") p.rule();
    else if (l.type === "text") p.line(l.value);
    else if (l.type === "row") p.columns(l.left, l.right);
    else p.bold(true).size(1, 2).columns(l.left, l.right).size(1, 1).bold(false);
  }
  p.feed(1)
    .align("center")
    .line(doc.footer ?? profile.footer ?? "");
  if (profile.cut) p.cut();
  else p.feed(4);
  return p.build();
}

export function textDocToHtml(doc: TextDoc): string {
  const body = doc.lines
    .map((l) => {
      if (l.type === "rule") return `<hr />`;
      if (l.type === "text") return `<div class="l">${escapeHtml(l.value)}</div>`;
      const cls = l.type === "big" ? "row big" : "row";
      return `<div class="${cls}"><span>${escapeHtml(l.left)}</span><b>${escapeHtml(l.right)}</b></div>`;
    })
    .join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8" /><title>${escapeHtml(doc.title)}</title>
<style>@page{size:80mm auto;margin:4mm}body{font-family:Menlo,Consolas,monospace;font-size:12px;width:72mm;margin:0;color:#111}
h1{font-size:14px;text-align:center;margin:0 0 2px}.sub{text-align:center;font-size:10px;margin-bottom:6px}
hr{border:0;border-top:1px dashed #111;margin:6px 0}.l{font-size:11px;padding:1px 0}
.row{display:flex;justify-content:space-between;gap:8px;font-size:11px;padding:1px 0}.row.big{font-size:14px;font-weight:700}
footer{margin-top:8px;text-align:center;font-size:10px;color:#444}</style></head><body>
<h1>${escapeHtml(doc.title)}</h1>${doc.subtitle ? `<div class="sub">${escapeHtml(doc.subtitle)}</div>` : ""}
${body}<footer>${escapeHtml(doc.footer ?? "")}</footer></body></html>`;
}

function escapeHtml(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/* -------------------------------------------------------- ruteo */

export function pickProfile(
  profiles: PrinterProfile[],
  doc: DocKind,
  allowFallback = true,
): PrinterProfile | null {
  const active = profiles.filter((p) => p.active);
  const matching = active.find((p) => p.roles.includes(doc));
  if (matching || !allowFallback) return matching ?? null;
  return active.find((p) => p.transport === "navegador") ?? active[0] ?? null;
}

export interface PrintResult {
  ok: boolean;
  profile: PrinterProfile | null;
  detail?: string;
}

/** Imprime una boleta/precuenta/detalle por el perfil que corresponda. */
export async function printReceiptVia(
  profile: PrinterProfile | null,
  data: ReceiptData,
): Promise<PrintResult> {
  if (!profile || profile.transport === "navegador") {
    printHtml(buildReceiptHtml(data));
    return { ok: true, profile };
  }
  try {
    const bytes = receiptToEscPos(profile, data);
    for (let i = 0; i < Math.max(1, profile.copies); i += 1) await sendRaw(profile, bytes);
    return { ok: true, profile };
  } catch (e) {
    // Nunca dejamos al cajero sin comprobante: se cae al navegador.
    printHtml(buildReceiptHtml(data));
    return { ok: false, profile, detail: e instanceof Error ? e.message : "Error de impresión" };
  }
}

export async function printTextDocVia(
  profile: PrinterProfile | null,
  doc: TextDoc,
  fallbackToBrowser = true,
): Promise<PrintResult> {
  if (!profile || profile.transport === "navegador") {
    printHtml(textDocToHtml(doc));
    return { ok: true, profile };
  }
  try {
    const bytes = textDocToEscPos(profile, doc);
    for (let i = 0; i < Math.max(1, profile.copies); i += 1) await sendRaw(profile, bytes);
    return { ok: true, profile };
  } catch (e) {
    if (fallbackToBrowser) printHtml(textDocToHtml(doc));
    return { ok: false, profile, detail: e instanceof Error ? e.message : "Error de impresión" };
  }
}

/** Impresión de prueba con todas las capacidades del perfil. */
export function testDoc(profile: PrinterProfile): TextDoc {
  return {
    title: "PRUEBA DE IMPRESIÓN",
    subtitle: `${profile.name} · ${TRANSPORT_LABEL[profile.transport]}`,
    lines: [
      { type: "text", value: `Papel: ${profile.paperWidth} mm (${profile.charsLine} caracteres)` },
      { type: "text", value: `Codificación: ${profile.codepage}` },
      { type: "text", value: "Acentos: áéíóú ñ ¿? ¡! °" },
      { type: "rule" },
      { type: "row", left: "Producto de ejemplo", right: "$9.900" },
      { type: "row", left: "Propina", right: "$1.000" },
      { type: "big", left: "TOTAL", right: "$10.900" },
      { type: "rule" },
      { type: "text", value: new Date().toLocaleString("es-CL") },
    ],
    footer: "Si lees esto, la impresora está lista.",
  };
}
