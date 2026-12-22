/**
 * @deprecated Logo corporativo anterior de BJ Servicios Informáticos. Se conserva solo para
 * atribuciones corporativas y fallbacks legacy/tenant; no usar como marca del producto BJresto.
 */
export const LEGACY_CORPORATE_LOGO_URL = "/assets/brand/bj-servicios-informaticos.webp";

/**
 * Versión de los assets de marca BJresto. Súbela cada vez que cambie un archivo
 * de `public/assets/brand/bjresto-*` para que navegadores y CDN no sirvan la copia anterior.
 */
const BJRESTO_BRAND_VERSION = "20261222";

/** Identidad visual exclusiva del panel global BJresto SaaS (no usar en espacios de tenant). */
export const BJRESTO_SAAS_ISOTIPO_URL = `/assets/brand/bjresto-isotipo.png?v=${BJRESTO_BRAND_VERSION}`;
/** Isotipo en blanco para fondos oscuros. */
export const BJRESTO_SAAS_ISOTIPO_ON_DARK_URL = `/assets/brand/bjresto-isotipo-on-dark.png?v=${BJRESTO_BRAND_VERSION}`;
export const BJRESTO_SAAS_WORDMARK_URL = `/assets/brand/bjresto-logo-horizontal.webp?v=${BJRESTO_BRAND_VERSION}`;
/** Logo completo proporcionado como referencia y variante para fondos oscuros. */
export const BJRESTO_SAAS_LOGO_URL = "/assets/brand/bjresto-logo-square.png";
export const BJRESTO_SAAS_LOGO_ON_DARK_URL = "/assets/brand/bjresto-logo-square-on-dark.png";

/** Dimensiones intrínsecas: reservan el espacio del logo y evitan saltos al hidratar. */
export const BJRESTO_SAAS_ISOTIPO_SIZE = { width: 512, height: 512 } as const;
export const BJRESTO_SAAS_WORDMARK_SIZE = { width: 1400, height: 612 } as const;
