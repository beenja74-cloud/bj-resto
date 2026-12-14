import type { MenuItem, ModifierOption } from "@/lib/pos-data";

export interface ParsedLine {
  text: string;
  qty: number;
  item: MenuItem | null;
  modifiers: ModifierOption[];
}

const WORD_QTY: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
  seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
};

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function singular(word: string): string {
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
  return word;
}

const stem = (s: string) => normalize(s).split(" ").filter(Boolean).map(singular);

function score(chunkWords: string[], name: string): number {
  const nameWords = stem(name);
  if (nameWords.length === 0) return 0;
  const hits = nameWords.filter((w) => chunkWords.includes(w)).length;
  return hits / nameWords.length;
}

/** Convierte "2 empanadas, 1 bebida sin hielo" en líneas de la carta. */
export function parseFreeTextOrder(text: string, menu: MenuItem[]): ParsedLine[] {
  const chunks = text
    .split(/[\n,;+]|\s+y\s+/i)
    .map((c) => c.trim())
    .filter(Boolean);
  const available = menu.filter((m) => m.available);
  return chunks.map((chunk) => {
    let words = normalize(chunk).split(" ").filter(Boolean);
    let qty = 1;
    const first = words[0] ?? "";
    const num = /^(\d{1,2})x?$/.exec(first);
    if (num?.[1]) {
      qty = Math.max(1, Number(num[1]));
      words = words.slice(1);
    } else if (WORD_QTY[first]) {
      qty = WORD_QTY[first];
      words = words.slice(1);
    }
    const stems = words.map(singular);
    let best: MenuItem | null = null;
    let bestScore = 0;
    for (const m of available) {
      const s = score(stems, m.name);
      if (s > bestScore || (s === bestScore && best && m.name.length > best.name.length)) {
        best = m;
        bestScore = s;
      }
    }
    const item = bestScore >= 0.5 ? best : null;
    const modifiers = item
      ? item.modifiers.filter((mod) => score(stems, mod.name) === 1)
      : [];
    return { text: chunk, qty, item, modifiers };
  });
}
