import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { VitePWA } from "vite-plugin-pwa";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";
import { defineConfig, type UserConfig } from "vite";

// Vitest also loads this config. The Cloudflare runtime plugin is only needed
// for Vite dev/build/preview and can interfere with Vitest's node environment.
const cloudflarePlugins =
  process.env["VITEST"] === "true" ? [] : [cloudflare({ viteEnvironment: { name: "ssr" } })];

const pwaPlugins = VitePWA({
  outDir: ".output/public",
  registerType: "autoUpdate",
  injectRegister: null,
  devOptions: { enabled: false },
  filename: "sw.js",
  manifest: false,
  workbox: {
    globDirectory: resolve(process.cwd(), ".cloudflare/output/v1/workers/default/assets"),
    navigateFallback: null,
    globPatterns: ["**/*.{js,css,html,svg,png,ico,woff,woff2}"],
    runtimeCaching: [
      {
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
});

// Keep vite-plugin-pwa bound to the client config, not the Cloudflare SSR Worker build.
const pwaMainPlugin = pwaPlugins[0];
const pwaConfigResolved = pwaMainPlugin?.configResolved;
if (pwaMainPlugin && typeof pwaConfigResolved === "function") {
  pwaMainPlugin.configResolved = function (config) {
    if (config.build.ssr) return;
    return pwaConfigResolved.call(this, config);
  };
}

const config = {
  plugins: [
    ...cloudflarePlugins,
    tanstackStart({ server: { entry: "server" } }),
    react(),
    tailwindcss(),
    ...pwaPlugins,
  ],
  server: { allowedHosts: true },
  build: { outDir: ".output" },
  environments: {
    client: { build: { outDir: ".output/public" } },
    server: { build: { outDir: ".output/server" } },
  },
  resolve: { tsconfigPaths: true },
} as unknown as UserConfig;

export default defineConfig(config);
