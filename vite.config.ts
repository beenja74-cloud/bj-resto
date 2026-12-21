import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { VitePWA } from "vite-plugin-pwa";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type ResolvedConfig, type UserConfig } from "vite";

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

const pwaPlugins = VitePWA({
  outDir: ".output/public",
  registerType: "autoUpdate",
  injectRegister: null,
  devOptions: { enabled: false },
  filename: "sw.js",
  manifest: false,
  workbox: {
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
}).map((plugin) => {
  if (plugin.name !== "vite-plugin-pwa" || typeof plugin.configResolved !== "function") {
    return plugin;
  }

  const configResolved = plugin.configResolved;
  return {
    ...plugin,
    configResolved: function (
      this: ThisParameterType<typeof configResolved>,
      config: ResolvedConfig,
    ) {
      // Keep the client config: the PWA plugin otherwise overwrites it with Nitro's SSR config.
      if (config.build.ssr) return;
      return configResolved.call(this, config);
    },
  };
});

const config = {
  plugins: [tanstackStart({ server: { entry: "server" } }), react(), tailwindcss(), ...pwaPlugins],
  server: { allowedHosts: true },
  build: { outDir: ".output" },
  environments: {
    client: { build: { outDir: ".output/public" } },
    server: { build: { outDir: ".output/server" } },
  },
  nitro: cloudflareNitroConfig,
  resolve: { tsconfigPaths: true },
} as unknown as UserConfig;

export default defineConfig(config);
