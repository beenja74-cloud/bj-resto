export const PUBLIC_SITE_ORIGIN = "https://bjresto.com";
export const PUBLIC_FALLBACK_SOCIAL_IMAGE = `${PUBLIC_SITE_ORIGIN}/assets/brand/bj-servicios-informaticos.webp`;

export interface PublicBranchIdentity {
  slug: string;
  branchName: string;
  restaurantName: string;
  logoUrl: string | null;
  color: string | null;
  landingTitle: string | null;
  landingDescription: string | null;
  locality: string | null;
}

export type PublicBranchLookup =
  { status: "found"; branch: PublicBranchIdentity } | { status: "not_found" | "unavailable" };

export interface PublicBranchHead {
  title: string;
  description: string;
  siteName: string;
  image: string;
  imageAlt: string;
  canonical: string;
  type: "restaurant" | "website";
  robots: "index, follow" | "noindex, nofollow";
  themeColor: string;
  branchSlug: string;
  iconUrl: string;
  iconType: string;
  manifestUrl: string;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i;
const HEX_COLOR_PATTERN = /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i;

export function isPublicBranchSlug(value: string): boolean {
  return value.length <= 100 && SLUG_PATTERN.test(value);
}

export function normalizePublicImageUrl(value: string | null | undefined): string | null {
  const candidate = value?.trim();
  if (!candidate || candidate.length > 2048) return null;

  try {
    const resolved = new URL(candidate, PUBLIC_SITE_ORIGIN);
    if (resolved.protocol !== "https:") return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

function cleanText(value: string | null | undefined, maxLength: number): string | null {
  const normalized = value?.replace(/\s+/g, " ").trim();
  return normalized ? normalized.slice(0, maxLength) : null;
}

function imageMime(value: string): string {
  const pathname = new URL(value, PUBLIC_SITE_ORIGIN).pathname.toLowerCase();
  if (pathname.endsWith(".svg")) return "image/svg+xml";
  if (pathname.endsWith(".webp")) return "image/webp";
  if (pathname.endsWith(".jpg") || pathname.endsWith(".jpeg")) return "image/jpeg";
  return "image/png";
}

function canonicalFor(pathname: string, slug: string): string {
  const route = pathname.startsWith("/restaurante/")
    ? "restaurante"
    : pathname.startsWith("/c/")
      ? "carta"
      : "carta";
  return `${PUBLIC_SITE_ORIGIN}/${route}/${encodeURIComponent(slug)}`;
}

export function buildPublicBranchHead(
  pathname: string,
  lookup: PublicBranchLookup,
): PublicBranchHead | null {
  const match = pathname.match(/^\/(restaurante|carta|c)\/([^/]+)\/?$/);
  if (!match) return null;

  let slug: string;
  try {
    slug = decodeURIComponent(match[2] ?? "");
  } catch {
    slug = match[2] ?? "";
  }
  const canonical = canonicalFor(pathname, slug);
  const isLanding = match[1] === "restaurante";
  const fallback: PublicBranchHead = {
    title: "Sucursal no disponible · BJresto",
    description: "No pudimos verificar la información pública de esta sucursal.",
    siteName: "BJresto",
    image: PUBLIC_FALLBACK_SOCIAL_IMAGE,
    imageAlt: "BJresto",
    canonical,
    type: isLanding ? "restaurant" : "website",
    robots: "noindex, nofollow",
    themeColor: "#fcfbf8",
    branchSlug: slug,
    iconUrl: "/icon.svg",
    iconType: "image/svg+xml",
    manifestUrl: "/manifest.webmanifest",
  };

  if (lookup.status !== "found" || lookup.branch.slug !== slug) return fallback;

  const { branch } = lookup;
  const restaurantName = cleanText(branch.restaurantName, 120) ?? "Restaurante";
  const branchName = cleanText(branch.branchName, 120);
  const name =
    branchName && branchName !== restaurantName
      ? `${restaurantName} · ${branchName}`
      : restaurantName;
  const customTitle = cleanText(branch.landingTitle, 140);
  const customDescription = cleanText(branch.landingDescription, 300);
  const locality = cleanText(branch.locality, 120);
  const title = isLanding ? (customTitle ?? `${name} · Restaurante`) : `Carta de ${name}`;
  const description = isLanding
    ? (customDescription ??
      `Conoce ${name}${locality ? ` en ${locality}` : ""}, revisa su información y abre su carta digital.`)
    : `Carta digital de ${name}: revisa platos, precios y disponibilidad actualizados.`;
  const image = normalizePublicImageUrl(branch.logoUrl) ?? PUBLIC_FALLBACK_SOCIAL_IMAGE;
  const iconUrl = normalizePublicImageUrl(branch.logoUrl) ?? "/icon.svg";
  const color = branch.color && HEX_COLOR_PATTERN.test(branch.color) ? branch.color : "#fcfbf8";

  return {
    title,
    description,
    siteName: restaurantName,
    image,
    imageAlt: `Logo de ${restaurantName}`,
    canonical,
    type: isLanding ? "restaurant" : "website",
    robots: "index, follow",
    themeColor: color,
    branchSlug: slug,
    iconUrl,
    iconType: imageMime(iconUrl),
    manifestUrl: `/api/public/branch-manifest?slug=${encodeURIComponent(slug)}`,
  };
}

export function buildPublicBranchManifest(branch: PublicBranchIdentity): Record<string, unknown> {
  const restaurantName = cleanText(branch.restaurantName, 120) ?? "Restaurante";
  const branchName = cleanText(branch.branchName, 120);
  const name =
    branchName && branchName !== restaurantName
      ? `${restaurantName} · ${branchName}`
      : restaurantName;
  const logoUrl = normalizePublicImageUrl(branch.logoUrl) ?? PUBLIC_FALLBACK_SOCIAL_IMAGE;
  const color = branch.color && HEX_COLOR_PATTERN.test(branch.color) ? branch.color : "#fcfbf8";
  const startUrl = `/restaurante/${encodeURIComponent(branch.slug)}`;
  return {
    id: startUrl,
    name,
    short_name: cleanText(restaurantName, 24) ?? "Restaurante",
    description:
      cleanText(branch.landingDescription, 300) ?? `Carta, información y servicios de ${name}.`,
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    background_color: color,
    theme_color: color,
    icons: [{ src: logoUrl, sizes: "any", type: imageMime(logoUrl), purpose: "any maskable" }],
  };
}
