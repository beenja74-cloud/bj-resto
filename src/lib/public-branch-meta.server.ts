import {
  isPublicBranchSlug,
  type PublicBranchIdentity,
  type PublicBranchLookup,
} from "./public-branch-meta";

const DEFAULT_SUPABASE_URL = "https://nvbrgayfxauqbzwhynmb.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";

function text(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized ? normalized.slice(0, maxLength) : null;
}

export async function lookupPublicBranchMetadata(
  slug: string,
  fetcher: typeof fetch = fetch,
): Promise<PublicBranchLookup> {
  if (!isPublicBranchSlug(slug)) return { status: "not_found" };

  const supabaseUrl = (process.env["SUPABASE_URL"] ?? DEFAULT_SUPABASE_URL).replace(/\/$/, "");
  const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? DEFAULT_PUBLISHABLE_KEY;
  const headers: Record<string, string> = {
    apikey: publishableKey,
    "Content-Type": "application/json",
  };
  if (!publishableKey.startsWith("sb_")) headers["Authorization"] = `Bearer ${publishableKey}`;

  try {
    const response = await fetcher(`${supabaseUrl}/rest/v1/rpc/saas_sucursales_publicas`, {
      method: "POST",
      headers,
      body: "{}",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { status: "unavailable" };

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) return { status: "unavailable" };
    const row = payload.find(
      (item): item is Record<string, unknown> =>
        item !== null && typeof item === "object" && "slug" in item && item.slug === slug,
    );
    if (!row) return { status: "not_found" };
    if (
      row["activa"] === false ||
      row["archivada"] === true ||
      row["restaurante_archivado"] === true
    )
      return { status: "not_found" };

    const branchName = text(row["nombre"], 120);
    const restaurantName = text(row["restaurante"], 120);
    if (!branchName || !restaurantName) return { status: "unavailable" };

    const branch: PublicBranchIdentity = {
      slug,
      branchName,
      restaurantName,
      logoUrl: text(row["logo_url"], 2048),
      color: text(row["color"], 32),
      landingTitle: text(row["landing_titulo"], 140),
      landingDescription: text(row["landing_bajada"], 300),
      locality: text(row["comuna"], 120),
    };
    return { status: "found", branch };
  } catch {
    return { status: "unavailable" };
  }
}
