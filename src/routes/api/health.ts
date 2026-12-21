import { createFileRoute } from "@tanstack/react-router";
import { getServicesHealth } from "@/lib/services-health";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const startedAt = Date.now();
        const url = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"] ?? "";
        const key =
          process.env["SUPABASE_PUBLISHABLE_KEY"] ??
          process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
          "";
        if (!url || !key) {
          return Response.json(
            { ok: false, service: "bjresto", app: "ok", database: "not_configured" },
            { status: 503, headers: { "cache-control": "no-store" } },
          );
        }

        try {
          const health = await getServicesHealth(url, key);
          return Response.json(
            {
              ok: health.ok,
              service: "bjresto",
              app: "ok",
              auth: health.auth,
              database: health.database,
              latency_ms: Date.now() - startedAt,
            },
            {
              status: health.ok ? 200 : 503,
              headers: { "cache-control": "no-store" },
            },
          );
        } catch {
          return Response.json(
            {
              ok: false,
              service: "bjresto",
              app: "ok",
              auth: "unreachable",
              database: "unreachable",
              latency_ms: Date.now() - startedAt,
            },
            { status: 503, headers: { "cache-control": "no-store" } },
          );
        }
      },
    },
  },
});
