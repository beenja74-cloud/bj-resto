/* ============================================================
 * Personalización de la carta pública.
 *
 * Se guarda en la base (tabla `carta_theme`, una sola fila) para que los
 * clientes que abren el QR vean los mismos colores, animación y mensajes
 * dulces que configuró el admin. Si la tabla todavía no existe, la carta
 * cae en los valores por defecto sin romperse.
 * ========================================================== */

import { useEffect, useState, type CSSProperties } from "react";
import { supabase } from "@/integrations/supabase/client";
import { normalizeLogoUrl } from "@/lib/logo-url";

export const ACCENTS = ["butter", "coral", "lime", "sky", "lila"] as const;
export const CORNERS = ["recto", "suave", "redondo"] as const;
export const ANIMATIONS = ["ninguna", "suave", "flotar", "rebote", "brillo"] as const;
export const BG_MODES = ["liso", "gradiente", "imagen"] as const;
export const DISPLAY_MODES = ["tarjetas", "fotos", "compacta"] as const;
/** Cómo se acepta el pedido de autoservicio. */
export const SELF_APPROVALS = ["auto", "aprobacion"] as const;
export type SelfApproval = (typeof SELF_APPROVALS)[number];

export type Accent = (typeof ACCENTS)[number];
export type Corner = (typeof CORNERS)[number];
export type CartaAnimation = (typeof ANIMATIONS)[number];
export type BgMode = (typeof BG_MODES)[number];
export type CartaDisplayMode = (typeof DISPLAY_MODES)[number];

export interface CartaTheme {
  /** Color de acento del encabezado y las etiquetas. */
  accent: Accent;
  /** Redondez de las tarjetas de la carta. */
  corner: Corner;
  /** Animación de entrada de los platos. */
  animation: CartaAnimation;
  /** Emoji/ícono del local en el encabezado. */
  emoji: string;
  /** Saludo cordial arriba de la carta. */
  greeting: string;
  /** Mensaje dulce al pie. */
  footer: string;
  /** Detalles dulces flotando en el encabezado. */
  sparkles: boolean;
  /** Usuario o enlace de Instagram (sin @ o URL completa). */
  instagram: string;
  /** Página o enlace de Facebook. */
  facebook: string;
  /** Usuario o enlace de TikTok. */
  tiktok: string;
  /** WhatsApp: número con o sin +. */
  whatsapp: string;
  /** Sitio web del local. */
  website: string;
  /** Saludo para la mañana (si está vacío se usa el general). */
  greeting_morning: string;
  /** Saludo para la tarde. */
  greeting_afternoon: string;
  /** Saludo para la noche. */
  greeting_night: string;
  /** Muestra la tarjeta rasca-y-gana al pie de la carta. */
  coupon_enabled: boolean;
  /** Título de la tarjeta sorpresa. */
  coupon_title: string;
  /** Premio que se revela al tocar. */
  coupon_reward: string;
  /** Letra chica del cupón. */
  coupon_note: string;
  /** Prefijo del código único del cupón (ej: «BJ» → BJ-7K3Q2»). */
  coupon_code_prefix: string;
  /** Descuento en pesos que otorga el regalo al validarlo en caja. */
  coupon_discount: number;
  /** Emoji del detalle sorpresa (regalo, flor, globo…). */
  coupon_emoji: string;
  /** Muestra el mini juego retro al pie de la carta. */
  game_enabled: boolean;
  /** Título del mini juego (aparece sobre la pantalla). */
  game_title: string;
  /** La carta se abre por secciones (una categoría a la vez) en vez de todo junto. */
  sections_mode: boolean;
  /** Letra chica del pie (precios, alérgenos…). Vacío la oculta. */
  footer_note: string;
  /** Título grande del encabezado de la carta (nombre del local). */
  title: string;
  /** Bajada bajo el título: horario, dirección, especialidad… */
  tagline: string;
  /** Logo del local (URL). Si está, reemplaza al emoji del encabezado. */
  logo_url: string;
  /** Imagen de portada arriba de la carta (URL). Vacío la oculta. */
  cover_url: string;
  /** Color propio del local en HEX (#RRGGBB). Vacío usa el color de acento. */
  brand_hex: string;
  /** Texto de la etiqueta del encabezado. Vacío la oculta. */
  header_badge: string;
  /** Imagen de fondo del encabezado (URL). Se muestra difuminada tras el título. */
  header_bg_url: string;
  /** Cuánto se difumina la imagen de fondo del encabezado (0 a 24 px). */
  header_blur: number;
  /** Presentación inicial de los productos. */
  display_mode: CartaDisplayMode;
  show_images: boolean;
  show_descriptions: boolean;
  show_prices: boolean;

  /** Muestra la tarjeta «comparte la carta» al pie. */
  share_enabled: boolean;
  /** Título de la tarjeta de compartir. */
  share_title: string;
  /** Bajada/mensaje de la tarjeta de compartir. */
  share_text: string;
  /** Texto del botón que abre AirDrop / Bluetooth / WhatsApp. */
  share_button_label: string;
  /** Muestra el QR de la carta dentro de la propia carta. */
  share_qr_enabled: boolean;
  /** Letra chica bajo el QR. */
  share_qr_note: string;
  /**
   * Dominio público donde vive la carta (ej: https://mirestaurante.cl).
   * El QR siempre apunta aquí; si está vacío se usa la dirección actual.
   */
  public_url: string;

  /* ---------- Bloque «Gana premios» de la carta pública ---------- */
  /** Muestra el bloque con todas las formas de ganar un premio. */
  rewards_enabled: boolean;
  rewards_title: string;
  rewards_text: string;
  /** Reseña de 5 estrellas en Google. */
  review_enabled: boolean;
  review_title: string;
  review_text: string;
  review_url: string;
  review_reward: string;
  review_discount: number;
  /** Muestra el botón de reseña al pie de la carta en todas las mesas. */
  review_always: boolean;

  /* ---------- Autoservicio: el comensal pide desde la carta ---------- */
  /** Los comensales pueden pedir solos (garzón opcional). */
  selfservice_enabled: boolean;
  /** Minutos de espera antes de mandar el pedido a cocina. */
  selfservice_minutes: number;
  /** Título del bloque de pedido en la carta. */
  selfservice_title: string;
  /** Explicación bajo el título. */
  selfservice_note: string;
  /** Cómo se acepta el pedido del comensal: solo (auto) o con visto bueno. */
  selfservice_approval: SelfApproval;
  /** El cliente puede elegir/cambiar cualquier mesa desde la carta. */
  selfservice_all_tables: boolean;
  /** Muestra el botón «Pedir desde mi mesa» (autoservicio opcional). */
  selfservice_button: boolean;
  /** Texto del cartel físico que identifica la mesa de autoservicio. */
  selfservice_sign: string;
  /** Foto/historia en redes etiquetando al local. */
  photo_enabled: boolean;
  photo_title: string;
  photo_text: string;
  photo_tag: string;
  photo_reward: string;
  photo_discount: number;
  /** Trae a un amigo. */
  referral_enabled: boolean;
  referral_title: string;
  referral_text: string;
  referral_reward: string;
  referral_discount: number;
  /** Cumpleaños: lo registra el garzón en el salón. */
  birthday_enabled: boolean;
  birthday_title: string;
  birthday_text: string;
  birthday_reward: string;
  birthday_discount: number;

  /* ---------- Fondo de la carta ---------- */
  /** Tipo de fondo: color liso, degradado o imagen. */
  bg_mode: BgMode;
  /** CSS del degradado elegido (ej: linear-gradient(135deg, #fff, #000)). */
  bg_gradient: string;
  /** Imagen de fondo de toda la carta (URL). */
  bg_image_url: string;
  /** Velo blanco sobre el fondo (0 a 90%) para que se lea bien la carta. */
  bg_overlay: number;
}

export const DEFAULT_CARTA_THEME: CartaTheme = {
  accent: "butter",
  corner: "suave",
  animation: "suave",
  emoji: "🍽️",
  greeting: "¡Bienvenidos! Que lo disfruten 💛",
  footer: "¡Gracias por visitarnos! Vuelve pronto 🍬",
  sparkles: true,
  instagram: "",
  facebook: "",
  tiktok: "",
  whatsapp: "",
  website: "",
  greeting_morning: "¡Buenos días! ☀️ ¿Partimos con un café?",
  greeting_afternoon: "¡Buenas tardes! 🌞 Hoy se antoja algo rico",
  greeting_night: "¡Buenas noches! 🌙 El postre es siempre buena idea",
  coupon_enabled: false,
  coupon_title: "Toca para descubrir tu sorpresa 🍬",
  coupon_reward: "¡Un café de regalo en tu próxima visita! ☕",
  coupon_note: "Muéstralo en caja · válido en tu próxima visita",
  coupon_code_prefix: "BJ",
  coupon_discount: 0,
  coupon_emoji: "🎁",
  game_enabled: false,
  game_title: "Come todo lo que puedas 🍽️",
  sections_mode: true,
  footer_note:
    "Los precios pueden variar. Consulta con el personal por alérgenos y preparaciones especiales.",
  title: "Nuestra carta",
  tagline: "",
  logo_url: "",
  cover_url: "",
  brand_hex: "",
  header_badge: "Disponibilidad en vivo",
  header_bg_url: "",
  header_blur: 8,
  display_mode: "tarjetas",
  show_images: true,
  show_descriptions: true,
  show_prices: true,

  share_enabled: true,
  share_title: "Pásale la carta a quien está al lado 💛",
  share_text: "Escanea el QR o toca el botón: le llega el enlace de la carta al instante.",
  share_button_label: "Compartir con quien está al lado",
  share_qr_enabled: true,
  share_qr_note: "Apunta la cámara al código",
  public_url: "",

  rewards_enabled: false,
  rewards_title: "Gana premios con nosotros 🎁",
  rewards_text: "Elige cómo quieres ganar tu premio. Te damos un código para mostrar en caja.",
  review_enabled: false,
  review_title: "Déjanos 5 estrellas en Google ⭐",
  review_text: "Cuéntale al mundo cómo lo pasaste y llévate un regalo.",
  review_url: "",
  review_reward: "Un postre de regalo",
  review_discount: 0,
  review_always: false,

  selfservice_enabled: false,
  selfservice_minutes: 5,
  selfservice_title: "Pide desde tu mesa 🛎️",
  selfservice_note:
    "Tu pedido se manda solo a cocina cuando se acabe el tiempo para cambiar de opinión.",
  selfservice_approval: "auto",
  selfservice_all_tables: false,
  selfservice_button: true,
  selfservice_sign: "Autoservicio · pide desde tu mesa",
  photo_enabled: false,
  photo_title: "Súbenos una foto 📸",
  photo_text: "Etiquétanos en tu historia y muestra la publicación en caja.",
  photo_tag: "",
  photo_reward: "Un café de regalo",
  photo_discount: 0,
  referral_enabled: false,
  referral_title: "Trae a un amigo 🤝",
  referral_text: "Comparte tu código: ganan los dos en la próxima visita.",
  referral_reward: "Descuento para los dos",
  referral_discount: 0,
  birthday_enabled: false,
  birthday_title: "¿Estás de cumpleaños? 🎂",
  birthday_text: "Avísale a tu garzón y celebramos contigo.",
  birthday_reward: "Descuento de cumpleaños",
  birthday_discount: 0,

  bg_mode: "liso",
  bg_gradient: "",
  bg_image_url: "",
  bg_overlay: 0,
};

/** ¿Es un color HEX válido escrito por el admin? */
export function isHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

/** Texto legible (oscuro o claro) sobre el color propio del local. */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#1a1a1a" : "#ffffff";
}

/**
 * Estilos del color propio del local. Si el admin no eligió un HEX, se
 * devuelve `null` y la carta usa las clases del color de acento.
 */
export function brandStyles(theme: CartaTheme): {
  solid: CSSProperties;
  soft: CSSProperties;
} | null {
  const hex = (theme.brand_hex || "").trim();
  if (!isHex(hex)) return null;
  return {
    solid: { backgroundColor: hex, color: inkOn(hex) },
    soft: { backgroundColor: `${hex}2e` },
  };
}

export function normalize(row: Record<string, unknown> | null): CartaTheme {
  if (!row) return DEFAULT_CARTA_THEME;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;
  return {
    accent: pick(row["accent"], ACCENTS, DEFAULT_CARTA_THEME.accent),
    corner: pick(row["corner"], CORNERS, DEFAULT_CARTA_THEME.corner),
    animation: pick(row["animation"], ANIMATIONS, DEFAULT_CARTA_THEME.animation),
    emoji: typeof row["emoji"] === "string" ? row["emoji"] : DEFAULT_CARTA_THEME.emoji,
    greeting: typeof row["greeting"] === "string" ? row["greeting"] : DEFAULT_CARTA_THEME.greeting,
    footer: typeof row["footer"] === "string" ? row["footer"] : DEFAULT_CARTA_THEME.footer,
    sparkles: typeof row["sparkles"] === "boolean" ? row["sparkles"] : DEFAULT_CARTA_THEME.sparkles,
    instagram: text(row["instagram"]),
    facebook: text(row["facebook"]),
    tiktok: text(row["tiktok"]),
    whatsapp: text(row["whatsapp"]),
    website: text(row["website"]),
    greeting_morning:
      typeof row["greeting_morning"] === "string"
        ? row["greeting_morning"]
        : DEFAULT_CARTA_THEME.greeting_morning,
    greeting_afternoon:
      typeof row["greeting_afternoon"] === "string"
        ? row["greeting_afternoon"]
        : DEFAULT_CARTA_THEME.greeting_afternoon,
    greeting_night:
      typeof row["greeting_night"] === "string"
        ? row["greeting_night"]
        : DEFAULT_CARTA_THEME.greeting_night,
    coupon_enabled:
      typeof row["coupon_enabled"] === "boolean"
        ? row["coupon_enabled"]
        : DEFAULT_CARTA_THEME.coupon_enabled,
    coupon_title:
      typeof row["coupon_title"] === "string"
        ? row["coupon_title"]
        : DEFAULT_CARTA_THEME.coupon_title,
    coupon_reward:
      typeof row["coupon_reward"] === "string"
        ? row["coupon_reward"]
        : DEFAULT_CARTA_THEME.coupon_reward,
    coupon_note:
      typeof row["coupon_note"] === "string" ? row["coupon_note"] : DEFAULT_CARTA_THEME.coupon_note,
    coupon_code_prefix:
      typeof row["coupon_code_prefix"] === "string"
        ? row["coupon_code_prefix"]
        : DEFAULT_CARTA_THEME.coupon_code_prefix,
    coupon_emoji:
      typeof row["coupon_emoji"] === "string" && row["coupon_emoji"].trim()
        ? row["coupon_emoji"]
        : DEFAULT_CARTA_THEME.coupon_emoji,
    game_enabled:
      typeof row["game_enabled"] === "boolean"
        ? row["game_enabled"]
        : DEFAULT_CARTA_THEME.game_enabled,
    game_title:
      typeof row["game_title"] === "string" && row["game_title"].trim()
        ? row["game_title"]
        : DEFAULT_CARTA_THEME.game_title,
    sections_mode:
      typeof row["sections_mode"] === "boolean"
        ? row["sections_mode"]
        : DEFAULT_CARTA_THEME.sections_mode,
    footer_note:
      typeof row["footer_note"] === "string" ? row["footer_note"] : DEFAULT_CARTA_THEME.footer_note,
    coupon_discount:
      typeof row["coupon_discount"] === "number" && Number.isFinite(row["coupon_discount"])
        ? Math.max(0, Math.trunc(row["coupon_discount"]))
        : DEFAULT_CARTA_THEME.coupon_discount,
    title:
      typeof row["title"] === "string" && row["title"].trim()
        ? row["title"]
        : DEFAULT_CARTA_THEME.title,
    tagline: text(row["tagline"]),
    logo_url: normalizeLogoUrl(text(row["logo_url"])),
    cover_url: text(row["cover_url"]),
    brand_hex: isHex(text(row["brand_hex"])) ? text(row["brand_hex"]) : "",
    header_badge:
      typeof row["header_badge"] === "string"
        ? row["header_badge"]
        : DEFAULT_CARTA_THEME.header_badge,
    header_bg_url: text(row["header_bg_url"]),
    header_blur:
      typeof row["header_blur"] === "number" && Number.isFinite(row["header_blur"])
        ? Math.min(24, Math.max(0, Math.trunc(row["header_blur"])))
        : DEFAULT_CARTA_THEME.header_blur,
    display_mode: pick(row["display_mode"], DISPLAY_MODES, DEFAULT_CARTA_THEME.display_mode),
    show_images:
      typeof row["show_images"] === "boolean"
        ? row["show_images"]
        : DEFAULT_CARTA_THEME.show_images,
    show_descriptions:
      typeof row["show_descriptions"] === "boolean"
        ? row["show_descriptions"]
        : DEFAULT_CARTA_THEME.show_descriptions,
    show_prices:
      typeof row["show_prices"] === "boolean"
        ? row["show_prices"]
        : DEFAULT_CARTA_THEME.show_prices,

    share_enabled:
      typeof row["share_enabled"] === "boolean"
        ? row["share_enabled"]
        : DEFAULT_CARTA_THEME.share_enabled,
    share_title:
      typeof row["share_title"] === "string" && row["share_title"].trim()
        ? row["share_title"]
        : DEFAULT_CARTA_THEME.share_title,
    share_text:
      typeof row["share_text"] === "string" ? row["share_text"] : DEFAULT_CARTA_THEME.share_text,
    share_button_label:
      typeof row["share_button_label"] === "string" && row["share_button_label"].trim()
        ? row["share_button_label"]
        : DEFAULT_CARTA_THEME.share_button_label,
    share_qr_enabled:
      typeof row["share_qr_enabled"] === "boolean"
        ? row["share_qr_enabled"]
        : DEFAULT_CARTA_THEME.share_qr_enabled,
    share_qr_note:
      typeof row["share_qr_note"] === "string"
        ? row["share_qr_note"]
        : DEFAULT_CARTA_THEME.share_qr_note,
    public_url: text(row["public_url"]),
    review_always:
      typeof row["review_always"] === "boolean"
        ? row["review_always"]
        : DEFAULT_CARTA_THEME.review_always,
    selfservice_enabled:
      typeof row["selfservice_enabled"] === "boolean"
        ? row["selfservice_enabled"]
        : DEFAULT_CARTA_THEME.selfservice_enabled,
    selfservice_minutes:
      typeof row["selfservice_minutes"] === "number" && Number.isFinite(row["selfservice_minutes"])
        ? Math.min(60, Math.max(0, Math.trunc(row["selfservice_minutes"])))
        : DEFAULT_CARTA_THEME.selfservice_minutes,
    selfservice_title:
      typeof row["selfservice_title"] === "string" && row["selfservice_title"].trim()
        ? row["selfservice_title"]
        : DEFAULT_CARTA_THEME.selfservice_title,
    selfservice_note:
      typeof row["selfservice_note"] === "string"
        ? row["selfservice_note"]
        : DEFAULT_CARTA_THEME.selfservice_note,
    selfservice_approval: pick(
      row["selfservice_approval"],
      SELF_APPROVALS,
      DEFAULT_CARTA_THEME.selfservice_approval,
    ),
    selfservice_all_tables:
      typeof row["selfservice_all_tables"] === "boolean"
        ? row["selfservice_all_tables"]
        : DEFAULT_CARTA_THEME.selfservice_all_tables,
    selfservice_button:
      typeof row["selfservice_button"] === "boolean"
        ? row["selfservice_button"]
        : DEFAULT_CARTA_THEME.selfservice_button,
    selfservice_sign:
      typeof row["selfservice_sign"] === "string"
        ? row["selfservice_sign"]
        : DEFAULT_CARTA_THEME.selfservice_sign,
    ...fondoTheme(row),
    ...premiosTheme(row),
  };
}

/** Campos del fondo de la carta (61_pos-carta-fondo.sql). */
function fondoTheme(row: Record<string, unknown>): Pick<CartaTheme, (typeof FONDO_KEYS)[number]> {
  const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const modo = row["bg_mode"];
  return {
    bg_mode: BG_MODES.includes(modo as BgMode) ? (modo as BgMode) : DEFAULT_CARTA_THEME.bg_mode,
    bg_gradient: texto(row["bg_gradient"]),
    bg_image_url: texto(row["bg_image_url"]),
    bg_overlay:
      typeof row["bg_overlay"] === "number" && Number.isFinite(row["bg_overlay"])
        ? Math.min(90, Math.max(0, Math.trunc(row["bg_overlay"])))
        : DEFAULT_CARTA_THEME.bg_overlay,
  };
}

/**
 * Fondo de toda la carta según lo que eligió el admin. Devuelve `null` cuando
 * el fondo es el de siempre (color liso del tema).
 */
export function pageBackgroundStyle(theme: CartaTheme): CSSProperties | null {
  if (theme.bg_mode === "gradiente" && theme.bg_gradient.trim()) {
    return { backgroundImage: theme.bg_gradient, backgroundAttachment: "fixed" };
  }
  if (theme.bg_mode === "imagen" && theme.bg_image_url.trim()) {
    return {
      backgroundImage: `url(${theme.bg_image_url})`,
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundAttachment: "fixed",
    };
  }
  return null;
}

/** Velo blanco sobre el fondo para que el texto se siga leyendo. */
export function pageOverlayStyle(theme: CartaTheme): CSSProperties | null {
  if (!pageBackgroundStyle(theme) || theme.bg_overlay <= 0) return null;
  return { backgroundColor: `rgba(255,255,255,${Math.min(90, theme.bg_overlay) / 100})` };
}

/** Campos del bloque «Gana premios» (51_pos-premios-unificados.sql). */
type PremiosTheme = Pick<CartaTheme, (typeof PREMIOS_KEYS)[number]>;

function premiosTheme(row: Record<string, unknown>): PremiosTheme {
  const out = {} as Record<string, unknown>;
  for (const key of PREMIOS_KEYS) {
    const fallback = DEFAULT_CARTA_THEME[key] as boolean | string | number;
    const value = row[key];
    if (typeof fallback === "boolean") {
      out[key] = typeof value === "boolean" ? value : fallback;
    } else if (typeof fallback === "number") {
      out[key] =
        typeof value === "number" && Number.isFinite(value)
          ? Math.max(0, Math.trunc(value))
          : fallback;
    } else {
      out[key] = typeof value === "string" ? value : fallback;
    }
  }
  return out as PremiosTheme;
}

/**
 * Código único del cupón para este dispositivo. Se guarda en el navegador del
 * cliente, así el mismo teléfono siempre muestra el mismo código y en caja se
 * puede anotar para no regalar dos veces lo mismo.
 */
export function couponCode(prefix: string): string {
  const limpio =
    (prefix || "BJ")
      .replace(/[^A-Za-z0-9]/g, "")
      .toUpperCase()
      .slice(0, 6) || "BJ";
  const clave = `carta-cupon:${limpio}`;
  if (typeof window === "undefined") return `${limpio}-XXXXX`;
  try {
    const guardado = window.localStorage.getItem(clave);
    if (guardado) return guardado;
  } catch {
    /* almacenamiento bloqueado: se genera uno al vuelo */
  }
  const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let cuerpo = "";
  const azar = new Uint32Array(5);
  crypto.getRandomValues(azar);
  for (const n of azar) cuerpo += alfabeto[n % alfabeto.length];
  const codigo = `${limpio}-${cuerpo}`;
  try {
    window.localStorage.setItem(clave, codigo);
  } catch {
    /* sin almacenamiento: el código vive solo en esta visita */
  }
  return codigo;
}

/** Identifica la sucursal que viaja en las cabeceras de este navegador. */
async function currentSucursalId(): Promise<string | null> {
  const { data, error } = await supabase.rpc("pos_sucursal_actual");
  return error || typeof data !== "string" ? null : data;
}

/** Lee la personalización del restaurante activo. Nunca lanza: cae en defaults. */
export async function fetchCartaTheme(): Promise<CartaTheme> {
  const sucursalId = await currentSucursalId();
  if (!sucursalId) return DEFAULT_CARTA_THEME;
  // La tabla carta_theme sólo la lee el personal con sesión: sin sesión (carta
  // pública) la lectura directa responde 401, así que se omite y la base queda
  // en los valores predeterminados; la personalización pública llega por RPC.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  let base = DEFAULT_CARTA_THEME;
  if (session) {
    const { data, error } = await supabase
      .from("carta_theme")
      .select("*")
      .eq("sucursal_id", sucursalId)
      .maybeSingle();
    if (error) return DEFAULT_CARTA_THEME;
    base = normalize((data as Record<string, unknown> | null) ?? null);
  }
  // La personalización avanzada es un addon gated server-side. PostgreSQL
  // devuelve NULL si el local está apagado, archivado o sin día vigente; en
  // ese caso la carta vuelve exactamente a la configuración predeterminada.
  const custom = await supabase.rpc("carta_personalizacion_publica", {
    p_sucursal: sucursalId,
  });
  const config = custom.data;
  if (!config || typeof config !== "object") return base;
  const customConfig = config as { theme?: unknown } & Record<string, unknown>;
  const theme = customConfig.theme;
  return normalize({
    ...base,
    ...customConfig,
    ...(theme && typeof theme === "object" ? (theme as Record<string, unknown>) : {}),
  });
}

/** Columnas que agrega la migración canónica de sorpresas. */
const SORPRESA_KEYS = [
  "greeting_morning",
  "greeting_afternoon",
  "greeting_night",
  "coupon_enabled",
  "coupon_title",
  "coupon_reward",
  "coupon_note",
  "coupon_code_prefix",
] as const;

/** Columnas que agrega la migración canónica de cupones. */
const CUPON_KEYS = ["coupon_discount", "coupon_emoji"] as const;

/** Columnas que agrega la migración canónica de juego. */
const JUEGO_KEYS = ["game_enabled", "game_title"] as const;

/** Columnas que agrega la migración canónica de secciones. */
const SECCIONES_KEYS = ["sections_mode"] as const;

/** Columnas que agrega la migración canónica de pie de carta. */
const PIE_KEYS = ["footer_note"] as const;

/** Columnas que agrega la migración canónica de branding. */
const BRANDING_KEYS = [
  "title",
  "tagline",
  "logo_url",
  "cover_url",
  "brand_hex",
  "header_badge",
] as const;

/** Columnas que agrega la migración canónica de compartir. */
const COMPARTIR_KEYS = [
  "share_enabled",
  "share_title",
  "share_text",
  "share_button_label",
  "share_qr_enabled",
  "share_qr_note",
] as const;

/** Columnas que agrega la migración canónica de URL pública. */
const URL_PUBLICA_KEYS = ["public_url"] as const;

/** Columnas que agrega la migración canónica de imagen de encabezado. */
const HEADER_IMAGEN_KEYS = ["header_bg_url", "header_blur"] as const;

/** Columnas que agrega la migración canónica de premios. */
export const PREMIOS_KEYS = [
  "rewards_enabled",
  "rewards_title",
  "rewards_text",
  "review_enabled",
  "review_title",
  "review_text",
  "review_url",
  "review_reward",
  "review_discount",
  "photo_enabled",
  "photo_title",
  "photo_text",
  "photo_tag",
  "photo_reward",
  "photo_discount",
  "referral_enabled",
  "referral_title",
  "referral_text",
  "referral_reward",
  "referral_discount",
  "birthday_enabled",
  "birthday_title",
  "birthday_text",
  "birthday_reward",
  "birthday_discount",
] as const;

/** Columnas que agrega la migración canónica de fondo. */
export const FONDO_KEYS = ["bg_mode", "bg_gradient", "bg_image_url", "bg_overlay"] as const;

/** Columnas que agrega la migración canónica de reseñas. */
export const RESENA_KEYS = ["review_always"] as const;

/** Columnas que agrega la migración canónica de autoservicio. */
export const AUTOSERVICIO_KEYS = [
  "selfservice_enabled",
  "selfservice_minutes",
  "selfservice_title",
  "selfservice_note",
] as const;

/** Columnas que agrega la migración canónica de aprobación de autoservicio. */
export const AUTOSERVICIO_APROBACION_KEYS = [
  "selfservice_approval",
  "selfservice_all_tables",
  "selfservice_button",
  "selfservice_sign",
] as const;

/** Dirección publicada de la app: el respaldo del QR cuando el admin no fijó otra. */
export const PUBLISHED_CARTA_BASE = "https://bjresto.lovable.app";

/** Direcciones de prueba/previsualización que no sirven en el teléfono del cliente. */
const PREVIEW_HOST = /localhost|127\.0\.0\.1|id-preview|lovableproject|lovable\.dev|\.local\b/i;

/**
 * Dirección pública de la carta.
 *
 * Prioridad: lo que el admin guardó para todo el local → lo que se fijó a mano
 * en este equipo → la dirección desde la que se abrió la app, salvo que sea
 * una previsualización o localhost → la app publicada.
 */
export function cartaPublicBase(theme: Pick<CartaTheme, "public_url">, fallback = ""): string {
  const local =
    typeof window === "undefined" ? "" : (window.localStorage.getItem("orderly-carta-base") ?? "");
  let base = (theme.public_url || local || "").trim();
  if (!base) {
    const propio = fallback.trim();
    base = propio && !PREVIEW_HOST.test(propio) ? propio : PUBLISHED_CARTA_BASE;
  }
  base = base.replace(/\/+$/, "");
  return /^https?:\/\//i.test(base) ? base : `https://${base}`;
}

/**
 * Enlace completo de la carta pública.
 *
 * `ruta` permite apuntar al local (y a la mesa) que se está viendo, para que
 * el QR de cada local/mesa no lleve nunca a la carta de otro:
 * `cartaPublicUrl(theme, origin, "/carta/los-angeles?mesa=4")`.
 */
export function cartaPublicUrl(
  theme: Pick<CartaTheme, "public_url">,
  fallback = "",
  ruta = "/carta",
): string {
  const limpia = ruta.startsWith("/") ? ruta : `/${ruta}`;
  return `${cartaPublicBase(theme, fallback)}${limpia}`;
}

/** Guarda la personalización para todo el local. */
export async function saveCartaTheme(theme: CartaTheme): Promise<{ error: string | null }> {
  const sucursalId = await currentSucursalId();
  if (!sucursalId) return { error: "No se pudo identificar la sucursal activa." };
  const row: Record<string, unknown> = {
    sucursal_id: sucursalId,
    ...theme,
    // El logo se guarda sólo como enlace seguro y en la fila de la sucursal
    // activa (sucursal_id); nunca se reutiliza la imagen de otro local.
    logo_url: normalizeLogoUrl(theme.logo_url),
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("carta_theme").upsert(row, { onConflict: "sucursal_id" });
  if (error && /column|schema cache/i.test(error.message)) {
    // Base sin la migración de sorpresas: se guarda el resto sin romper.
    for (const k of [
      ...SORPRESA_KEYS,
      ...CUPON_KEYS,
      ...JUEGO_KEYS,
      ...SECCIONES_KEYS,
      ...PIE_KEYS,
      ...BRANDING_KEYS,
      ...COMPARTIR_KEYS,
      ...URL_PUBLICA_KEYS,
      ...HEADER_IMAGEN_KEYS,
      ...PREMIOS_KEYS,
      ...RESENA_KEYS,
      ...AUTOSERVICIO_KEYS,
      ...AUTOSERVICIO_APROBACION_KEYS,
      ...FONDO_KEYS,
    ])
      delete row[k];
    const retry = await supabase.from("carta_theme").upsert(row);
    return {
      error: retry.error
        ? retry.error.message
        : "Guardado parcial: aplica las migraciones canónicas de carta en supabase/migrations para activar todas las opciones.",
    };
  }
  return { error: error?.message ?? null };
}

/** Saludo según la hora local del cliente, con el general como respaldo. */
export function greetingNow(theme: CartaTheme, date = new Date()): string {
  const h = date.getHours();
  const porHora =
    h < 12 ? theme.greeting_morning : h < 19 ? theme.greeting_afternoon : theme.greeting_night;
  return (porHora || "").trim() || theme.greeting;
}

/* ---------- Sellos dulces de cada plato ---------- */

export const BADGES = [
  { key: "chef", label: "Favorito del chef", icon: "⭐" },
  { key: "top", label: "Lo más pedido", icon: "🔥" },
  { key: "nuevo", label: "Nuevo", icon: "🆕" },
  { key: "veggie", label: "Vegetariano", icon: "🌱" },
  { key: "picante", label: "Picante", icon: "🌶️" },
] as const;

export type BadgeKey = (typeof BADGES)[number]["key"];

export function badgeOf(key: string | null | undefined) {
  return BADGES.find((b) => b.key === key) ?? null;
}

/** Personalización reactiva para la carta pública y la vista previa. */
/** Tema inicial mientras carga el real de la base: sin textos visibles
 *  para no mostrar saludos o despedidas genéricas que no corresponden a la
 *  sucursal. Los colores/acento sí quedan para que el esqueleto se vea bien. */
export const LOADING_CARTA_THEME: CartaTheme = {
  ...DEFAULT_CARTA_THEME,
  greeting: "",
  footer: "",
  footer_note: "",
  title: "",
  tagline: "",
  header_badge: "",
};

export function useCartaTheme(refreshKey = 0) {
  const [theme, setTheme] = useState<CartaTheme>(LOADING_CARTA_THEME);
  useEffect(() => {
    let alive = true;
    setTheme(LOADING_CARTA_THEME);
    void fetchCartaTheme().then((t) => {
      if (alive) setTheme(t);
    });
    return () => {
      alive = false;
    };
  }, [refreshKey]);
  return theme;
}

/* ---------- Traducción del tema a clases de Tailwind ---------- */

export const ACCENT_LABEL: Record<Accent, string> = {
  butter: "Mantequilla",
  coral: "Coral",
  lime: "Lima",
  sky: "Cielo",
  lila: "Lila",
};

export const ANIMATION_LABEL: Record<CartaAnimation, string> = {
  ninguna: "Sin animación",
  suave: "Aparición suave",
  flotar: "Flotar",
  rebote: "Rebote",
  brillo: "Brillo",
};

export const CORNER_LABEL: Record<Corner, string> = {
  recto: "Bordes rectos",
  suave: "Bordes suaves",
  redondo: "Bien redondeado",
};

export const accentBg: Record<Accent, string> = {
  butter: "bg-butter text-butter-foreground",
  coral: "bg-coral text-coral-foreground",
  lime: "bg-lime text-lime-foreground",
  sky: "bg-sky text-sky-foreground",
  lila: "bg-lila text-lila-foreground",
};

export const accentSoft: Record<Accent, string> = {
  butter: "bg-butter/35",
  coral: "bg-coral/25",
  lime: "bg-lime/30",
  sky: "bg-sky/30",
  lila: "bg-lila/30",
};

export const cornerCard: Record<Corner, string> = {
  recto: "rounded-none",
  suave: "rounded-2xl",
  redondo: "rounded-[2rem]",
};

export const animationClass: Record<CartaAnimation, string> = {
  ninguna: "",
  suave: "carta-anim-suave",
  flotar: "carta-anim-flotar",
  rebote: "carta-anim-rebote",
  brillo: "carta-anim-brillo",
};

/* ---------- Redes sociales ---------- */

export type SocialKey = "instagram" | "facebook" | "tiktok" | "whatsapp" | "website";

export const SOCIALS: { key: SocialKey; label: string; icon: string; placeholder: string }[] = [
  { key: "instagram", label: "Instagram", icon: "📸", placeholder: "@mirestorant" },
  { key: "facebook", label: "Facebook", icon: "👍", placeholder: "mirestorant" },
  { key: "tiktok", label: "TikTok", icon: "🎵", placeholder: "@mirestorant" },
  { key: "whatsapp", label: "WhatsApp", icon: "💬", placeholder: "+56 9 1234 5678" },
  { key: "website", label: "Sitio web", icon: "🌐", placeholder: "mirestorant.cl" },
];

/** Convierte lo que escribió el admin (usuario, número o URL) en un enlace válido. */
export function socialHref(key: SocialKey, raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (key === "whatsapp") {
    const digits = value.replace(/[^\d]/g, "");
    return digits ? `https://wa.me/${digits}` : null;
  }
  if (/^https?:\/\//i.test(value)) return value;
  if (key === "website") return `https://${value.replace(/^\/+/, "")}`;
  const handle = value.replace(/^@/, "").replace(/^\/+/, "");
  if (key === "instagram") return `https://instagram.com/${handle}`;
  if (key === "facebook") return `https://facebook.com/${handle}`;
  return `https://tiktok.com/@${handle}`;
}

/** Redes configuradas, listas para pintar. */
export function socialLinks(theme: CartaTheme) {
  return SOCIALS.map((s) => ({ ...s, href: socialHref(s.key, theme[s.key]) })).filter(
    (s): s is (typeof SOCIALS)[number] & { href: string } => Boolean(s.href),
  );
}

/* ---------- Reseña de 5 estrellas en Google ---------- */

export type ReviewLinkState = "vacio" | "listo" | "convertido" | "invalido";

/**
 * Convierte lo que pegó el admin en un enlace de reseña con 5 estrellas.
 * Acepta `g.page/r/…`, `maps.app.goo.gl/…`, `search.google.com/local/writereview?placeid=…`
 * y direcciones normales de la ficha con `place_id`/`cid`.
 * Devuelve `null` si no sirve como enlace de reseña.
 */
export function reviewHref(theme: Pick<CartaTheme, "review_url">): string | null {
  const raw = (theme.review_url || "").trim();
  if (!raw) return null;
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw.replace(/^\/+/, "")}`;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const withRating = (u: URL) => {
    if (!u.searchParams.has("rating")) u.searchParams.set("rating", "5");
    return u.toString();
  };

  // Enlace corto que ya abre el formulario de reseña.
  if (host === "g.page" && /^\/r\//.test(url.pathname)) return withRating(url);
  if (host === "maps.app.goo.gl" || host === "goo.gl") return url.toString();

  // Formulario clásico de reseña.
  if (host === "search.google.com" && url.pathname.includes("/local/writereview")) {
    const placeid = url.searchParams.get("placeid");
    if (placeid) {
      return withRating(new URL(`https://search.google.com/local/writereview?placeid=${placeid}`));
    }
    return withRating(url);
  }

  // Ficha normal del negocio: se convierte al formulario de reseña si trae el id.
  if (host.endsWith("google.com") || host.startsWith("google.")) {
    const placeid = url.searchParams.get("place_id") ?? url.searchParams.get("placeid");
    if (placeid) {
      return withRating(new URL(`https://search.google.com/local/writereview?placeid=${placeid}`));
    }
    const cid = url.searchParams.get("cid");
    if (cid)
      return withRating(new URL(`https://search.google.com/local/writereview?placeid=${cid}`));
    return null;
  }
  return null;
}

/** Estado del enlace pegado por el admin, para el aviso del panel. */
export function reviewLinkStatus(theme: Pick<CartaTheme, "review_url">): {
  state: ReviewLinkState;
  message: string;
  href: string | null;
} {
  const raw = (theme.review_url || "").trim();
  if (!raw) {
    return {
      state: "vacio",
      message: "Pega el enlace de tu ficha de Google para activar el botón.",
      href: null,
    };
  }
  const href = reviewHref(theme);
  if (!href) {
    return {
      state: "invalido",
      message:
        "Este enlace no sirve para pedir reseñas. Copia el de «Pide reseñas» en tu ficha de Google (https://g.page/r/…).",
      href: null,
    };
  }
  if (
    href.toLowerCase().replace(/^https?:\/\//, "") === raw.toLowerCase().replace(/^https?:\/\//, "")
  ) {
    return { state: "listo", message: "Enlace listo: abre Google para dejar la reseña.", href };
  }
  return {
    state: "convertido",
    message: "Convertimos tu enlace al formato de reseña con 5 estrellas ya marcadas.",
    href,
  };
}
