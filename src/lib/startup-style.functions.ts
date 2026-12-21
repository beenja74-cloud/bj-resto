import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { resolveStartupStyle } from "@/lib/startup-style";

/** Public visual settings only; never reads operational data or uses admin credentials. */
export const getStartupStyle = createServerFn({ method: "GET" }).handler(async () => {
  // Preserve the external installation; these fallbacks are public credentials.
  const url = process.env["SUPABASE_URL"] ?? "https://nvbrgayfxauqbzwhynmb.supabase.co";
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
  const requestUrl = new URL(getRequest().url);
  const branch =
    requestUrl.searchParams.get("sucursal") ??
    requestUrl.pathname.match(/^\/(?:c|carta|restaurante)\/([^/]+)/)?.[1];
  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_")) headers["Authorization"] = `Bearer ${key}`;
  if (branch && /^[a-zA-Z0-9_-]{1,100}$/.test(branch)) headers["x-pos-sucursal"] = branch;
  const read = async (
    table: string,
    select: string,
    filter = "",
  ): Promise<Record<string, unknown> | null> => {
    // Two attempts: a single network hiccup must not serve default styles.
    for (let attempt = 0; attempt < 2; attempt++)
      try {
        const response = await fetch(`${url}/rest/v1/${table}?select=${select}&limit=1${filter}`, {
          headers,
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) {
          if (response.status >= 500) continue;
          return null;
        }
        const rows: unknown = await response.json();
        const first: unknown = Array.isArray(rows) ? rows[0] : null;
        return first && typeof first === "object" ? (first as Record<string, unknown>) : null;
      } catch {
        // retry once, then fall back
      }
    return null;
  };
  // Team changes must reach visitors immediately; never cache this response.
  setResponseHeader("Cache-Control", "no-store");
  const [global, local] = await Promise.all([
    (async () => {
      const base =
        "app_skin,modo,marca_acento,marca_accion,marca_alerta,marca_fondo,marca_tinta,fuente_titulos,fuente_texto,logo_url";
      return (
        (await read(
          "saas_estilo",
          `${base},fuente_titulos_panel,fuente_texto_panel,fuente_titulos_portada,fuente_texto_portada,fuente_titulos_carta,fuente_texto_carta`,
        )) ??
        (await read("saas_estilo", base)) ??
        (await read("saas_estilo", "app_skin,modo"))
      );
    })(),
    read("carta_theme", "app_skin", "&id=eq.1"),
  ]);
  return resolveStartupStyle(global, local);
});
