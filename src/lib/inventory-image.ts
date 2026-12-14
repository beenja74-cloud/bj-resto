const ALLOWED_IMAGE_PROTOCOLS = new Set(["http:", "https:"]);

/**
 * Normaliza un enlace que el usuario pega en inventario.
 * Se permiten URLs web y rutas internas de almacenamiento; no se aceptan
 * javascript:, data: ni otros esquemas ejecutables.
 */
export function normalizeInventoryImageUrl(value: string | null | undefined): string | null {
  const raw = value?.trim() ?? "";
  if (!raw) return null;
  if (raw.startsWith("/manus-storage/")) return raw;
  try {
    const url = new URL(raw);
    return ALLOWED_IMAGE_PROTOCOLS.has(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

export function isInventoryImageUrl(value: string | null | undefined): boolean {
  return normalizeInventoryImageUrl(value) !== null;
}
