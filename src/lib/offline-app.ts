/**
 * Registro del modo offline de la app (service worker).
 *
 * Se registra sólo en la app publicada: nunca en el editor, en una vista previa
 * dentro de un marco ni en desarrollo, para no dejar copias viejas pegadas.
 * `?sw=off` en la dirección desactiva y limpia el modo offline.
 */

import { refusesOfflineRegistration } from "@/lib/offline-policy";

const SW_URL = "/sw.js";
let registrationWork: Promise<void> | null = null;

function refuses(): boolean {
  if (typeof window === "undefined") return true;
  if (!("serviceWorker" in navigator)) return true;
  return refusesOfflineRegistration({
    production: import.meta.env.PROD,
    framed: window.top !== window.self,
    hostname: window.location.hostname,
    search: window.location.search,
  });
}

async function unregisterApp() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.allSettled(
    regs
      .filter((r) =>
        [r.active, r.installing, r.waiting].some(
          (w) => w && new URL(w.scriptURL).pathname === SW_URL,
        ),
      )
      .map((r) => r.unregister()),
  );
}

export function registerOfflineApp(): Promise<void> {
  if (registrationWork) return registrationWork;
  registrationWork = (async () => {
    if (refuses()) {
      await unregisterApp();
      return;
    }
    const registration = await navigator.serviceWorker.register(SW_URL, {
      scope: "/",
      updateViaCache: "none",
    });
    await navigator.serviceWorker.ready;
    // TanStack has no index.html fallback. Seed the initial server-rendered
    // document, which was fetched before the worker took control.
    if (!/^\/(?:~oauth|api)(?:\/|$)/.test(location.pathname)) {
      const cache = await caches.open(`workbox-runtime-${registration.scope}`);
      const url = location.pathname + location.search;
      if (!(await cache.match(url))) {
        const response = await fetch(url, { credentials: "same-origin" });
        if (response.ok && response.headers.get("content-type")?.includes("text/html")) {
          await cache.put(url, response);
        }
      }
    }
  })().catch(() => {
    /* Offline support is optional; never break startup. */
  });
  return registrationWork;
}
