// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

// Nitro reenvía `wrangler` aunque el tipo del wrapper solo exponga estas opciones Cloudflare.
const cloudflareNitroConfig = {
  cloudflare: {
    nodeCompat: true,
    deployConfig: true,
    wrangler: {
      vars: {
        SUPABASE_URL: "https://nvbrgayfxauqbzwhynmb.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7",
      },
    },
  },
};

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  nitro: cloudflareNitroConfig,
  vite: {
    server: {
      // El preview del sandbox usa un subdominio dinámico de Manus.
      allowedHosts: true,
    },
    plugins: [
      // Modo offline: la app se guarda en el equipo para que abra aunque se
      // caiga internet en pleno turno. Sólo se activa en la app publicada.
      VitePWA({
        // El plugin debe inspeccionar los assets del cliente, no el servidor.
        outDir: ".output/public",
        registerType: "autoUpdate",
        injectRegister: null,
        devOptions: { enabled: false },
        filename: "sw.js",
        // Una sola fuente: public/manifest.webmanifest.
        manifest: false,
        workbox: {
          navigateFallback: null,
          globPatterns: ["**/*.{js,css,html,svg,png,ico,woff,woff2}"],
          runtimeCaching: [
            {
              // Pantallas: primero la red, y si no hay, la última copia guardada.
              urlPattern: ({ url, request }) =>
                request.mode === "navigate" &&
                url.origin === self.location.origin &&
                !/^\/(?:~oauth|api)(?:\/|$)/.test(url.pathname),
              handler: "NetworkFirst",
              options: { networkTimeoutSeconds: 4 },
            },
            {
              urlPattern: ({ url, request }) =>
                url.origin === self.location.origin &&
                ["script", "style", "font", "image"].includes(request.destination) &&
                /\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.[^/]+$/.test(url.pathname),
              handler: "CacheFirst",
              options: {
                cacheName: "pos-recursos",
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
          ],
        },
      }),
    ],
  },
});
