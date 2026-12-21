import { createFileRoute } from "@tanstack/react-router";
import { buildPublicBranchManifest, isPublicBranchSlug } from "@/lib/public-branch-meta";
import { lookupPublicBranchMetadata } from "@/lib/public-branch-meta.server";

export const Route = createFileRoute("/api/public/branch-manifest")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const slug = new URL(request.url).searchParams.get("slug") ?? "";
        if (!isPublicBranchSlug(slug)) {
          return Response.json({ error: "Sucursal inválida" }, { status: 400 });
        }

        const lookup = await lookupPublicBranchMetadata(slug);
        if (lookup.status === "unavailable") {
          return Response.json(
            { error: "No pudimos verificar la identidad de esta sucursal" },
            { status: 503, headers: { "cache-control": "no-store" } },
          );
        }
        if (lookup.status !== "found") {
          return Response.json({ error: "Sucursal no disponible" }, { status: 404 });
        }

        return new Response(JSON.stringify(buildPublicBranchManifest(lookup.branch)), {
          headers: {
            "content-type": "application/manifest+json; charset=utf-8",
            "cache-control": "public, max-age=300, stale-while-revalidate=600",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
