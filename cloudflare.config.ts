import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig({
  accountId: "29a2378e88b22a24794884503b5f1378",
  worker: {
    name: "beenja74-cloud-bj-resto",
    entrypoint: "@tanstack/react-start/server-entry",
    workersDev: true,
    previewUrls: true,
    compatibilityDate: "2026-12-21",
    compatibilityFlags: ["nodejs_compat"],
    env: {
      SUPABASE_URL: bindings.text("https://nvbrgayfxauqbzwhynmb.supabase.co"),
      SUPABASE_PUBLISHABLE_KEY: bindings.text("sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7"),
    },
    triggers: [triggers.fetch({ pattern: "bjresto.com/*", zone: "bjresto.com" })],
    observability: { enabled: true },
  },
});
