import type { MenuItem, ModifierOption } from "@/lib/pos-data";

export interface ParsedLine {
  text: string;
  qty: number;
  item: MenuItem | null;
  modifiers: ModifierOption[];
}

const WORD_QTY: Record<string, number> = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
};

const STOP_WORDS = new Set([
  "a",
  "al",
  "de",
  "del",
  "el",
  "la",
  "las",
  "los",
  "un",
  "una",
  "unos",
  "unas",
  "y",
  "e",
  "o",
  "u",
  "con",
  "sin",
  "por",
  "para",
  "que",
  "sea",
]);
const LEADING_FILLERS = new Set(["que", "sea", "mejor", "dame", "quiero", "pon", "ponga"]);
const CORRECTION_MARKER =
  /\b(?:correcci[oó]n|corrijo|en realidad|mejor dicho|perd[oó]n)\b\s*[:,.-]?\s*/gi;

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
const meaningful = (words: string[]) => words.filter((word) => !STOP_WORDS.has(word));

function score(queryWords: string[], name: string): number {
  const nameWords = meaningful(stem(name));
  if (nameWords.length === 0) return 0;
  const hits = nameWords.filter((word) => queryWords.includes(word)).length;
  return hits / nameWords.length;
}

export function hasCorrectionInstruction(text: string): boolean {
  CORRECTION_MARKER.lastIndex = 0;
  return CORRECTION_MARKER.test(text);
}

function latestInstruction(text: string): string {
  CORRECTION_MARKER.lastIndex = 0;
  let end = 0;
  for (const match of text.matchAll(CORRECTION_MARKER)) {
    end = (match.index ?? 0) + match[0].length;
  }
  return end > 0 ? text.slice(end).trim() : text;
}

function removeLeadingFillers(words: string[]): string[] {
  const result = [...words];
  while (result.length > 0 && LEADING_FILLERS.has(result[0] ?? "")) result.shift();
  return result;
}

function matchItem(queryWords: string[], menu: MenuItem[]): MenuItem | null {
  const candidates = menu
    .map((item) => ({ item, nameWords: meaningful(stem(item.name)) }))
    .filter(({ nameWords }) => nameWords.length > 0)
    .map((candidate) => ({ ...candidate, score: score(queryWords, candidate.item.name) }));
  const bestScore = Math.max(0, ...candidates.map((candidate) => candidate.score));
  if (bestScore < 0.5) return null;

  const best = candidates.filter((candidate) => candidate.score === bestScore);
  const longestName = Math.max(...best.map((candidate) => candidate.nameWords.length));
  const mostSpecific = best.filter((candidate) => candidate.nameWords.length === longestName);
  const differentNames = new Set(mostSpecific.map((candidate) => normalize(candidate.item.name)));

  // Si dos productos distintos empatan, pedir revisión manual en vez de elegir el primero.
  if (differentNames.size > 1) return null;

  // Una palabra compartida por varios artículos no identifica un producto concreto.
  if (queryWords.length === 1) {
    const matchingNames = new Set(
      candidates
        .filter(({ nameWords }) => nameWords.includes(queryWords[0] ?? ""))
        .map(({ item }) => normalize(item.name)),
    );
    if (matchingNames.size > 1) return null;
  }

  return mostSpecific[0]?.item ?? null;
}

function includesPhrase(text: string, phrase: string): boolean {
  if (!phrase) return false;
  return ` ${text} `.includes(` ${phrase} `);
}

/** Convierte texto inequívoco de comanda en líneas; una corrección sustituye lo dicho antes. */
export function parseFreeTextOrder(text: string, menu: MenuItem[]): ParsedLine[] {
  const instruction = latestInstruction(text);
  if (!instruction) return [];

  const chunks = instruction
    .split(/[\n,;.!?+]+|\s+y\s+/i)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
  const available = menu.filter((item) => item.available);

  return chunks.map((chunk) => {
    let words = normalize(chunk).split(" ").filter(Boolean);
    words = removeLeadingFillers(words);

    let qty = 1;
    const first = words[0] ?? "";
    const numericQty = /^(\d{1,2})x?$/.exec(first);
    if (numericQty?.[1]) {
      qty = Math.max(1, Number(numericQty[1]));
      words = words.slice(1);
    } else if (WORD_QTY[first]) {
      qty = WORD_QTY[first];
      words = words.slice(1);
    }

    const queryWords = meaningful(words.map(singular));
    const item = matchItem(queryWords, available);
    const normalizedChunk = normalize(chunk);
    const modifiers = item
      ? item.modifiers.filter((modifier) =>
          includesPhrase(normalizedChunk, normalize(modifier.name)),
        )
      : [];

    // Las palabras que no pertenecen ni al artículo ni a un modificador quedan sin resolver.
    // Así "la bebida va normal" no puede convertirse en un artículo parcial por compartir "la".
    if (item) {
      const itemWords = meaningful(stem(item.name));
      const modifierWords = meaningful(modifiers.flatMap((modifier) => stem(modifier.name)));
      const unresolved = queryWords.filter(
        (word) => !itemWords.includes(word) && !modifierWords.includes(word),
      );
      if (unresolved.length > 0) {
        return { text: chunk, qty, item: null, modifiers: [] };
      }
    }

    return { text: chunk, qty, item, modifiers };
  });
}

/** Sólo se pueden agregar pedidos completos: nunca se inserta un subconjunto reconocido. */
export function canSubmitFreeTextOrder(
  lines: ParsedLine[],
): lines is Array<ParsedLine & { item: MenuItem }> {
  return lines.length > 0 && lines.every((line) => line.item !== null);
}
