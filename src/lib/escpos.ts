/* ============================================================
 * Generador de comandos ESC/POS para impresoras térmicas.
 *
 * Produce los bytes crudos que entienden las impresoras de 58 y
 * 80 mm (Epson TM, Xprinter, Bixolon, genéricas chinas, etc.).
 * Se usa en los transportes de red (IP:9100), bluetooth y USB.
 * ========================================================== */

export type Align = "left" | "center" | "right";

const ESC = 0x1b;
const GS = 0x1d;

/** Tabla de códigos ESC/POS para acentos latinos. */
const CODEPAGES: Record<string, { code: number; map: Record<string, number> }> = {
  CP437: { code: 0, map: {} },
  CP850: { code: 2, map: {} },
  CP858: { code: 19, map: {} },
  WPC1252: { code: 16, map: {} },
};

// Latín-1 cubre lo que necesitamos en español para CP850/858/1252.
const LATIN1 = "áéíóúñÁÉÍÓÚÑüÜ¿¡°";
const CP850_BYTES = [
  0xa0, 0x82, 0xa1, 0xa2, 0xa3, 0xa4, 0xb5, 0x90, 0xd6, 0xe0, 0xe9, 0xa5, 0x81, 0x9a, 0xa8, 0xad,
  0xf8,
];
const CP437_BYTES = [
  0xa0, 0x82, 0xa1, 0xa2, 0xa3, 0xa4, 0x41, 0x90, 0x45, 0x49, 0x4f, 0xa5, 0x81, 0x9a, 0xa8, 0xad,
  0xf8,
];
LATIN1.split("").forEach((ch, i) => {
  CODEPAGES["CP850"]!.map[ch] = CP850_BYTES[i]!;
  CODEPAGES["CP858"]!.map[ch] = CP850_BYTES[i]!;
  CODEPAGES["CP437"]!.map[ch] = CP437_BYTES[i]!;
  CODEPAGES["WPC1252"]!.map[ch] = ch.charCodeAt(0);
});

export class EscPos {
  private parts: number[] = [];
  readonly width: number;
  private codepage: string;

  constructor(opts?: { charsPerLine?: number; codepage?: string }) {
    this.width = opts?.charsPerLine ?? 48;
    this.codepage = CODEPAGES[opts?.codepage ?? "CP437"] ? (opts?.codepage ?? "CP437") : "CP437";
    this.raw(ESC, 0x40); // init
    this.raw(ESC, 0x74, CODEPAGES[this.codepage]!.code); // select codepage
  }

  raw(...bytes: number[]): this {
    this.parts.push(...bytes);
    return this;
  }

  private encode(text: string): number[] {
    const map = CODEPAGES[this.codepage]!.map;
    const out: number[] = [];
    for (const ch of text) {
      if (map[ch] !== undefined) out.push(map[ch]!);
      else {
        const code = ch.charCodeAt(0);
        out.push(code < 128 ? code : 0x3f); // '?' para lo no soportado
      }
    }
    return out;
  }

  align(a: Align): this {
    return this.raw(ESC, 0x61, a === "center" ? 1 : a === "right" ? 2 : 0);
  }

  bold(on: boolean): this {
    return this.raw(ESC, 0x45, on ? 1 : 0);
  }

  size(w: 1 | 2, h: 1 | 2): this {
    return this.raw(GS, 0x21, ((w - 1) << 4) | (h - 1));
  }

  text(value: string): this {
    return this.raw(...this.encode(value));
  }

  line(value = ""): this {
    return this.text(value).raw(0x0a);
  }

  /** Línea con etiqueta a la izquierda y valor pegado a la derecha. */
  columns(left: string, right: string): this {
    const space = Math.max(1, this.width - left.length - right.length);
    return this.line(`${left}${" ".repeat(space)}${right}`);
  }

  /** Fila de producto: cantidad, nombre (con corte) y total a la derecha. */
  item(qty: number, name: string, total: string): this {
    const prefix = `${qty}x `;
    const room = this.width - prefix.length - total.length - 1;
    const clean = name.length > room ? `${name.slice(0, Math.max(1, room - 1))}…` : name;
    const space = Math.max(1, this.width - prefix.length - clean.length - total.length);
    return this.line(`${prefix}${clean}${" ".repeat(space)}${total}`);
  }

  rule(char = "-"): this {
    return this.line(char.repeat(this.width));
  }

  feed(lines = 1): this {
    return this.raw(ESC, 0x64, lines);
  }

  drawer(): this {
    return this.raw(ESC, 0x70, 0x00, 0x19, 0xfa);
  }

  beep(times = 2): this {
    return this.raw(ESC, 0x42, times, 3);
  }

  qr(data: string, size = 6): this {
    const bytes = this.encode(data);
    const len = bytes.length + 3;
    return this.raw(GS, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0x00)
      .raw(GS, 0x28, 0x6b, 3, 0, 0x31, 0x43, size)
      .raw(GS, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x30)
      .raw(GS, 0x28, 0x6b, len & 0xff, (len >> 8) & 0xff, 0x31, 0x50, 0x30, ...bytes)
      .raw(GS, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30);
  }

  cut(): this {
    return this.feed(4).raw(GS, 0x56, 0x42, 0x00);
  }

  build(): Uint8Array {
    return new Uint8Array(this.parts);
  }
}

export function chunk(data: Uint8Array, size: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < data.length; i += size) out.push(data.slice(i, i + size));
  return out;
}

export function toBase64(data: Uint8Array): string {
  let binary = "";
  for (const b of data) binary += String.fromCharCode(b);
  return btoa(binary);
}
