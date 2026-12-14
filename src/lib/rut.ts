/** Normaliza y valida un RUT chileno (RUN) con su dígito verificador módulo 11. */
export function normalizeRut(input: string): string {
  const compact = input
    .trim()
    .toUpperCase()
    .replace(/[.\s-]/g, "");
  if (!/^\d{1,8}[0-9K]$/.test(compact)) {
    throw new Error("Ingresa un RUT válido, con dígito verificador.");
  }

  const body = compact.slice(0, -1).replace(/^0+/, "");
  if (!body) throw new Error("El RUT no es válido.");
  const verifier = compact.slice(-1);
  let sum = 0;
  let factor = 2;
  for (let i = body.length - 1; i >= 0; i -= 1) {
    sum += Number(body[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const remainder = 11 - (sum % 11);
  const expected = remainder === 11 ? "0" : remainder === 10 ? "K" : String(remainder);
  if (verifier !== expected) throw new Error("El RUT no es válido.");
  return `${body}-${verifier}`;
}

export function isValidRut(input: string): boolean {
  try {
    normalizeRut(input);
    return true;
  } catch {
    return false;
  }
}
