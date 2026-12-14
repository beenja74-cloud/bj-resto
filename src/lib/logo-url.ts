/** Enlace de logo seguro para mostrarlo en la carta o en el panel. */
export function normalizeLogoUrl(value: string | null | undefined): string {
  const raw = value?.trim() ?? "";
  if (!raw) return "";
  if (raw.startsWith("/manus-storage/")) return raw;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

/** El logo local siempre gana; el global sólo es respaldo cuando no hay uno local. */
export function logoDeCarta(local: string | null | undefined, global: string | null | undefined) {
  return normalizeLogoUrl(local) || normalizeLogoUrl(global);
}
