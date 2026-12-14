import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_CARTA_THEME, normalize, type CartaTheme } from "@/lib/carta-theme";

export type CartaLayout = "classic" | "cards" | "story" | "compact";
export type CartaPreset = "editorial" | "minimal" | "festiva" | "neon";

export interface CartaCustomConfig {
  preset: CartaPreset;
  layout: CartaLayout;
  featured_sections: string[];
  hero_title: string;
  hero_subtitle: string;
  show_prices: boolean;
  show_allergens: boolean;
  card_radius: number;
  theme: Partial<CartaTheme>;
}

export const DEFAULT_CUSTOM_CONFIG: CartaCustomConfig = {
  preset: "editorial",
  layout: "classic",
  featured_sections: [],
  hero_title: "",
  hero_subtitle: "",
  show_prices: true,
  show_allergens: true,
  card_radius: 18,
  theme: {},
};

export interface CartaCustomRecord {
  sucursal_id: string;
  tenant_id: string;
  enabled: boolean;
  config: CartaCustomConfig;
  updated_at: string;
}

function safeConfig(value: unknown): CartaCustomConfig {
  if (!value || typeof value !== "object") return DEFAULT_CUSTOM_CONFIG;
  const raw = value as Partial<CartaCustomConfig>;
  return {
    ...DEFAULT_CUSTOM_CONFIG,
    ...raw,
    preset: ["editorial", "minimal", "festiva", "neon"].includes(String(raw.preset))
      ? (raw.preset as CartaPreset)
      : "editorial",
    layout: ["classic", "cards", "story", "compact"].includes(String(raw.layout))
      ? (raw.layout as CartaLayout)
      : "classic",
    featured_sections: Array.isArray(raw.featured_sections)
      ? raw.featured_sections.filter((x): x is string => typeof x === "string").slice(0, 12)
      : [],
    hero_title: typeof raw.hero_title === "string" ? raw.hero_title.slice(0, 120) : "",
    hero_subtitle: typeof raw.hero_subtitle === "string" ? raw.hero_subtitle.slice(0, 240) : "",
    show_prices: raw.show_prices !== false,
    show_allergens: raw.show_allergens !== false,
    card_radius: Math.min(32, Math.max(0, Number(raw.card_radius) || 18)),
    theme: raw.theme && typeof raw.theme === "object" ? raw.theme : {},
  };
}

export async function fetchCartaCustomizacion(
  sucursalId: string,
): Promise<CartaCustomRecord | null> {
  const { data, error } = await supabase.rpc("saas_carta_personalizacion_admin", {
    p_sucursal: sucursalId,
  });
  if (error || !data) return null;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  return {
    ...(row as CartaCustomRecord),
    config: safeConfig((row as { config?: unknown }).config),
  };
}

export async function saveCartaCustomizacion(
  sucursalId: string,
  enabled: boolean,
  config: CartaCustomConfig,
): Promise<CartaCustomRecord> {
  const { data, error } = await supabase.rpc("saas_carta_personalizacion_guardar", {
    p_sucursal: sucursalId,
    p_enabled: enabled,
    p_config: safeConfig(config),
  });
  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("La base no devolvió la personalización guardada");
  return {
    ...(row as CartaCustomRecord),
    config: safeConfig((row as { config?: unknown }).config),
  };
}

export async function resetCartaCustomizacion(sucursalId: string): Promise<void> {
  const { error } = await supabase.rpc("saas_carta_personalizacion_reset", {
    p_sucursal: sucursalId,
  });
  if (error) throw new Error(error.message);
}

/**
 * Resuelve la carta pública: la personalización avanzada sólo se mezcla si
 * PostgreSQL la devuelve para una sucursal activa con día vigente.
 */
export async function fetchCartaThemeWithCustomizacion(sucursalId: string): Promise<CartaTheme> {
  const { data } = await supabase.rpc("carta_personalizacion_publica", {
    p_sucursal: sucursalId,
  });
  if (!data || typeof data !== "object") return DEFAULT_CARTA_THEME;
  const config = safeConfig(data);
  const theme = config.theme && typeof config.theme === "object" ? config.theme : {};
  return normalize({ ...DEFAULT_CARTA_THEME, ...theme });
}
