const BDM_PRODUCT_IMAGE_PATTERN =
  /(?:\/fprods\/|\/assets\/bdm-lounge\/product-)([a-f0-9]{32})\.(?:jpe?g|png|webp)(?:[?#].*)?$/i;

/**
 * BDM tiene una copia local de las imágenes exportadas desde Toteat.
 * Las URLs remotas pueden expirar o dejar de responder; el hash del archivo
 * permite servir el WebP versionado local sin depender de hotlinking.
 */
export function resolveBdmToteatImageUrl(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;

  const match = raw.match(BDM_PRODUCT_IMAGE_PATTERN);
  if (!match?.[1]) return raw;

  return `/assets/bdm-lounge/product-${match[1].toLowerCase()}.webp`;
}
