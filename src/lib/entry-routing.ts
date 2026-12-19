import { canView, VIEWS, type AppSession } from "@/lib/access";

export interface EntryLocal {
  slug: string;
  nombre: string;
}

/** UI destinations only; database authorization remains authoritative. */
export function entryDestination(session: AppSession, requested?: string | null): string {
  const preferred =
    session.role === "cocina" ? "/cocina" : session.role === "admin" ? "/dashboard" : "/app/mesas";
  const allowed = VIEWS.filter((view) => canView(session, view.key));
  if (
    requested &&
    requested.startsWith("/") &&
    !requested.startsWith("//") &&
    !requested.includes("\\") &&
    ![...requested].some((char) => char.charCodeAt(0) <= 0x20)
  ) {
    const path = requested.split(/[?#]/)[0];
    if (
      allowed.some((view) => view.to === path) ||
      (path && /^\/pedido\/[^/]+$/.test(path) && canView(session, "mesas"))
    ) {
      // Rebuild the branch explicitly; never accept another branch from a return URL.
      return path ?? preferred;
    }
  }
  return allowed.some((view) => view.to === preferred) ? preferred : (allowed[0]?.to ?? "/entrar");
}

export function chooseEntryLocal(
  locals: EntryLocal[],
  hintedSlug?: string | null,
): EntryLocal | null {
  if (hintedSlug) return locals.find((local) => local.slug === hintedSlug) ?? null;
  return locals.length === 1 ? (locals[0] ?? null) : null;
}

export function entryUrl(path: string, slug?: string | null, returnTo?: string | null): string {
  const search = new URLSearchParams();
  if (slug) search.set("sucursal", slug);
  if (returnTo) search.set("volver", returnTo);
  return search.size ? `${path}?${search}` : path;
}

/** Account sessions revalidate assignments; staff resume only their verified workplace. */
export function entryContinuationUrl(
  session: AppSession,
  hintedSlug?: string | null,
  returnTo?: string | null,
): string {
  return session.kind === "admin"
    ? entryUrl("/auth", hintedSlug, returnTo)
    : entryUrl(entryDestination(session, returnTo), session.sucursalSlug);
}
/** Pending work belongs to the current local and must sync before leaving. */
export function canLeaveWorkplace(pendingCount: number, syncing: boolean): boolean {
  return pendingCount === 0 && !syncing;
}
