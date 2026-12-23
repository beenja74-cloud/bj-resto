import type { ErrorComponentProps } from "@tanstack/react-router";
// Proyecto BJresto importado
import {
  QueryClient,
  QueryClientProvider,
  queryOptions,
  useSuspenseQuery,
} from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { isBaitPath, trapIntruder } from "@/lib/traps";
import { AuthProvider } from "@/lib/auth-context";
import { LogsTracker } from "@/components/pos/LogsTracker";
import { registerOfflineApp } from "@/lib/offline-app";
import { useSharedSkin } from "@/lib/use-skin";
import { seccionDeRuta, useMarcaGlobal } from "@/lib/use-marca";
import {
  MARCA_CACHE_KEY,
  MARCA_CSS_KEY,
  MARCA_FUENTES_KEY,
  fuentesDeSeccion,
  hojaDeFuentes,
  variables,
} from "@/lib/marca";
import { getStartupStyle } from "@/lib/startup-style.functions";
import { StartupStyleContext } from "@/lib/startup-style-context";
import { getPublicBranchMetadata } from "@/lib/public-branch-meta.functions";
import { buildPublicBranchHead } from "@/lib/public-branch-meta";
import {
  capturarTicketContinuidad,
  cargarEstadoContinuidad,
  leerTicketContinuidad,
} from "@/lib/demo-continuidad";

const startupStyleQuery = queryOptions({
  queryKey: ["startup-style"],
  queryFn: () => getStartupStyle(),
  staleTime: 0,
});
import {
  fijarSucursalDeLaUrl,
  fijarSucursalDeLaUrlVerificada,
  salirDeSucursal,
  sucursalDeLaUrl,
} from "@/lib/sucursal";
import { useSucursalEnLaUrl } from "@/lib/sucursal-url";
import { isStaffEntryRoute } from "@/lib/sucursal-route";
import appCss from "../styles.css?url";
import { reportRuntimeError } from "../lib/runtime-error-reporting";
import { readLastSafeRoute, rememberSafeRoute } from "@/lib/route-memory";
import { CookieConsent, PublicAnalytics } from "@/components/public/PublicSite";
import { WhatsAppFlotante } from "@/components/soporte/WhatsAppSoporte";
import { InstallAppProvider } from "@/components/pos/InstallApp";
import {
  BJRESTO_SAAS_ISOTIPO_SIZE,
  BJRESTO_SAAS_ISOTIPO_URL,
  BJRESTO_SAAS_WORDMARK_URL,
} from "@/components/brand-assets";

// Solo superficies públicas/globales del producto; las rutas de sucursal usan metadata propia.
const SAAS_BRANDED_PATHS = new Set([
  "/",
  "/acerca-de",
  "/agradecimientos",
  "/como-funciona",
  "/contacto",
  "/demo",
  "/diferencia",
  "/elproducto",
  "/equipo",
  "/presentacion",
  "/para-agentes",
  "/preguntasfrecuentes",
  "/privacidad",
  "/retornodeinversion",
  "/saas",
  "/terminos",
  "/trabaja-con-nosotros",
  "/tumarca",
]);

function NotFoundComponent() {
  const [lastRoute, setLastRoute] = useState<string | null>(null);
  useEffect(() => {
    const path = window.location.pathname + window.location.search;
    if (isBaitPath(path)) trapIntruder("ruta_senuelo", { ruta: path.slice(0, 200) });
    setLastRoute(readLastSafeRoute());
  }, []);
  return (
    <div className="grid min-h-screen place-items-center bg-canvas px-4 text-ink">
      <div className="w-full max-w-lg rounded-3xl border-2 border-ink bg-card p-7 text-center shadow-[6px_6px_0_0_var(--color-ink)] sm:p-10">
        <Link
          to="/presentacion"
          aria-label="BJresto, volver a presentación"
          className="mx-auto grid size-16 place-items-center overflow-hidden rounded-2xl border-2 border-ink bg-card shadow-[2px_2px_0_0_var(--color-ink)]"
        >
          <img
            src={BJRESTO_SAAS_ISOTIPO_URL}
            {...BJRESTO_SAAS_ISOTIPO_SIZE}
            decoding="async"
            alt="BJresto"
            className="size-full object-contain"
          />
        </Link>
        <p className="mt-6 font-display text-7xl font-bold leading-none">404</p>
        <h1 className="mt-4 font-display text-2xl font-bold">No encontramos esta página.</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink/60">
          La dirección puede estar mal escrita o la página cambió de lugar. Desde aquí puedes volver
          a un lugar conocido:
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {lastRoute ? (
            <a
              href={lastRoute}
              className="basis-full rounded-xl border-2 border-ink bg-lime px-4 py-2.5 text-sm font-bold shadow-[3px_3px_0_0_var(--color-ink)]"
            >
              Volver a donde estabas
            </a>
          ) : null}
          <Link
            to="/carta"
            className="rounded-xl border-2 border-ink bg-canvas px-4 py-2.5 text-sm font-semibold"
          >
            Ver carta
          </Link>
          <Link
            to="/"
            className="rounded-xl border-2 border-ink bg-canvas px-4 py-2.5 text-sm font-semibold"
          >
            Ir al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const [retryCount, setRetryCount] = useState(0);
  const [lastRoute, setLastRoute] = useState<string | null>(null);
  const currentPath = useRouterState({ select: (s) => s.location.pathname });
  const retryAllowed = retryCount < 2;
  useEffect(() => {
    reportRuntimeError(error, { boundary: "tanstack_root_error_component" });
    void import("@/lib/logs").then(({ logError, flushLogs }) => {
      logError("pantalla_caida", error, { boundary: "root" });
      void flushLogs();
    });
  }, [error]);
  useEffect(() => {
    const route = readLastSafeRoute();
    setLastRoute(route && route !== currentPath ? route : null);
  }, [currentPath]);

  return (
    <div className="grid min-h-screen place-items-center bg-canvas px-4 text-ink">
      <div className="w-full max-w-md rounded-3xl border-2 border-ink bg-card p-7 text-center shadow-[6px_6px_0_0_var(--color-ink)]">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl border-2 border-ink bg-coral/30 font-display text-xl font-bold">
          !
        </div>
        <h1 className="mt-5 font-display text-2xl font-bold">Algo no cargó bien</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink/60">
          Puedes reintentar la pantalla o volver al inicio. Si el problema continúa, escríbenos para
          revisarlo.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            disabled={!retryAllowed}
            onClick={() => {
              if (!retryAllowed) return;
              setRetryCount((count) => count + 1);
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-xl border-2 border-ink bg-lime px-4 py-2.5 text-sm font-bold shadow-[3px_3px_0_0_var(--color-ink)]"
          >
            {retryAllowed ? `Reintentar (${2 - retryCount})` : "Reintentos agotados"}
          </button>
          {!retryAllowed && (
            <p className="basis-full text-xs font-semibold text-coral">
              Para evitar un bucle, vuelve al inicio y abre nuevamente la sección.
            </p>
          )}
          {lastRoute ? (
            <a
              href={lastRoute}
              className="inline-flex items-center justify-center rounded-xl border-2 border-ink bg-butter px-4 py-2.5 text-sm font-semibold"
            >
              Volver a la última sección
            </a>
          ) : null}
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-xl border-2 border-ink bg-canvas px-4 py-2.5 text-sm font-semibold"
          >
            Ir al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async ({ context, location }) => {
    const pathMatch = location.pathname.match(/^\/(?:restaurante|carta|c)\/([^/]+)\/?$/);
    let publicBranch = null;
    if (pathMatch?.[1]) {
      let slug = pathMatch[1];
      try {
        slug = decodeURIComponent(slug);
      } catch {
        // El validador de la server function rechazará el slug mal formado.
      }
      publicBranch = await getPublicBranchMetadata({ data: { slug } });
    }
    return {
      style: await context.queryClient.ensureQueryData(startupStyleQuery),
      seccion: seccionDeRuta(location.pathname),
      pathname: location.pathname,
      publicBranch,
    };
  },
  staleTime: 0,
  pendingMs: 0,
  pendingComponent: () => (
    <div role="status" className="grid min-h-screen place-items-center bg-canvas text-ink">
      <span className="animate-pulse font-display text-lg">Cargando…</span>
    </div>
  ),
  head: ({ loaderData }) => {
    const branchHead = loaderData
      ? buildPublicBranchHead(
          loaderData.pathname,
          loaderData.publicBranch ?? { status: "unavailable" },
        )
      : null;
    const pathname = (loaderData?.pathname ?? "/").replace(/\/+$/, "") || "/";
    const isSaasBrandRoute = SAAS_BRANDED_PATHS.has(pathname);
    const saasLogo = BJRESTO_SAAS_ISOTIPO_URL;
    const socialLogo = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;
    const logo = branchHead?.iconUrl ?? saasLogo;
    const socialImage = branchHead?.image ?? socialLogo;
    const manifest =
      branchHead?.manifestUrl ??
      (isSaasBrandRoute ? "/manifest-saas.webmanifest" : "/manifest.webmanifest");
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          name: "google-site-verification",
          content: "b3FnuOiK4sp5p0WsgsjQioVah6sf5XbCfxIub4GBKfw",
        },
        {
          name: "google-site-verification",
          content: "QP0M6KwlHtaZN_H0ntZS3sbYNf55hCxMXVaNrpD0IeQ",
        },
        { title: branchHead?.title ?? "BJresto · Terminal de restaurante" },
        {
          name: "description",
          content:
            branchHead?.description ??
            "Terminal de punto de venta para restaurantes: mesas, pedidos, cocina, caja e inventario.",
        },
        ...(branchHead
          ? [
              { name: "robots", content: branchHead.robots },
              { property: "og:title", content: branchHead.title },
              { property: "og:description", content: branchHead.description },
              { property: "og:url", content: branchHead.canonical },
              { property: "og:site_name", content: branchHead.siteName },
              { property: "og:image", content: branchHead.image },
              { property: "og:image:alt", content: branchHead.imageAlt },
              { property: "og:type", content: branchHead.type },
              { property: "og:locale", content: "es_CL" },
              { name: "twitter:card", content: "summary_large_image" },
              { name: "twitter:title", content: branchHead.title },
              { name: "twitter:description", content: branchHead.description },
              { name: "twitter:image", content: branchHead.image },
              { name: "twitter:image:alt", content: branchHead.imageAlt },
            ]
          : [
              { property: "og:title", content: "BJresto · Terminal de restaurante" },
              { property: "og:site_name", content: "BJresto" },
              {
                property: "og:description",
                content: "Opera mesas, comandas, cocina y cobros desde un solo terminal.",
              },
              { property: "og:image", content: socialImage },
              {
                property: "og:image:alt",
                content: "Logo de BJresto",
              },
              { property: "og:type", content: "website" },
              { name: "twitter:card", content: "summary_large_image" },
              { name: "twitter:image", content: socialImage },
              {
                name: "twitter:image:alt",
                content: "Logo de BJresto",
              },
            ]),
        { name: "theme-color", content: branchHead?.themeColor ?? "#fcfbf8" },
      ],
      links: [
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        {
          rel: "stylesheet",
          id: "marca-fuentes",
          href: loaderData
            ? (() => {
                const f = fuentesDeSeccion(loaderData.style.marca, loaderData.seccion);
                return hojaDeFuentes(f.titulos, f.texto);
              })()
            : "https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap",
        },
        {
          rel: "stylesheet",
          href: appCss,
        },
        ...(branchHead
          ? [
              { rel: "icon", href: logo, type: branchHead.iconType },
              { rel: "apple-touch-icon", href: logo },
              { rel: "manifest", href: manifest },
            ]
          : [
              {
                rel: "icon",
                href: logo,
                type: logo.endsWith(".svg") ? "image/svg+xml" : undefined,
              },
              { rel: "apple-touch-icon", href: logo },
              { rel: "manifest", href: manifest },
            ]),
        ...(branchHead ? [{ rel: "canonical", href: branchHead.canonical }] : []),
      ],
      scripts: [
        {
          type: "text/javascript",
          children: loaderData
            ? `
          (function () {
            const settings = ${JSON.stringify(loaderData.style).replace(/</g, "\\u003c")};
            try {
              localStorage.setItem("orderly-theme", settings.modo);
              localStorage.setItem("orderly-skin", settings.skin);
              localStorage.setItem("${MARCA_CACHE_KEY}", JSON.stringify(settings.marca));
              localStorage.removeItem("${MARCA_CSS_KEY}");
              localStorage.removeItem("${MARCA_FUENTES_KEY}");
              sessionStorage.setItem("orderly-marca-synced", "1");
              sessionStorage.setItem("orderly-skin-synced", "1");
            } catch (e) {}
          })();
        `
            : "",
        },
      ],
    };
  },

  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const initial = Route.useLoaderData();
  const skinClass =
    initial?.style.skin === "neobrutal" ? "" : initial ? `skin-${initial.style.skin}` : "";
  const css = initial
    ? variables(initial.style.marca, {
        seccion: initial.seccion,
        oscuro: initial.style.modo === "dark",
      })
    : undefined;
  return (
    // SSR supplies the final palette, skin and fonts; later interactive
    // preferences may change these attributes without hydration warnings.
    <html
      lang="es"
      className={`${initial?.style.modo === "dark" ? "dark" : ""} ${skinClass}`.trim()}
      style={css}
      suppressHydrationWarning
    >
      <head suppressHydrationWarning>
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const initial = Route.useLoaderData();
  return (
    <QueryClientProvider client={queryClient}>
      <StartupStyleProvider initial={initial.style} />
    </QueryClientProvider>
  );
}

function StartupStyleProvider({
  initial,
}: {
  initial: Awaited<ReturnType<typeof getStartupStyle>>;
}) {
  const { queryClient } = Route.useRouteContext();
  const { data } = useSuspenseQuery({ ...startupStyleQuery, initialData: initial });
  useEffect(() => {
    const refresh = () => void queryClient.invalidateQueries({ queryKey: ["startup-style"] });
    window.addEventListener("orderly-style-saved", refresh);
    return () => window.removeEventListener("orderly-style-saved", refresh);
  }, [queryClient]);
  return (
    <StartupStyleContext.Provider value={data}>
      <RootContent style={data} />
    </StartupStyleContext.Provider>
  );
}

function RootContent({ style }: { style: Awaited<ReturnType<typeof getStartupStyle>> }) {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigationStatus = useRouterState({ select: (s) => s.status });
  useEffect(() => {
    if (navigationStatus === "idle") rememberSafeRoute(pathname);
  }, [navigationStatus, pathname]);
  useEffect(() => {
    const revisarContinuidad = async () => {
      const ticket = capturarTicketContinuidad() ?? leerTicketContinuidad();
      if (!ticket) return;
      try {
        const estado = await cargarEstadoContinuidad(ticket);
        if (
          estado.expirado &&
          !estado.enviado &&
          window.location.pathname !== "/continuidad-demo"
        ) {
          window.location.replace("/continuidad-demo");
        }
      } catch {
        // Mantener el resto del sitio disponible si el enlace aún no puede validarse.
      }
    };
    void revisarContinuidad();
    const id = window.setInterval(() => void revisarContinuidad(), 60_000);
    return () => window.clearInterval(id);
  }, [pathname]);
  const isCustomerFacing =
    pathname === "/demo" ||
    pathname === "/carta" ||
    pathname.startsWith("/carta/") ||
    pathname.startsWith("/c/") ||
    pathname.startsWith("/restaurante/") ||
    pathname === "/carta-qr" ||
    pathname === "/privacidad" ||
    pathname === "/terminos" ||
    pathname === "/agradecimientos" ||
    pathname === "/trabaja-con-nosotros" ||
    pathname === "/mayoria-de-edad" ||
    pathname === "/acerca-de" ||
    pathname === "/contacto";
  // También reacciona a navegación interna con otro ?sucursal=, no sólo al
  // primer arranque. Así el POS no puede mostrar temporalmente el local previo.
  useSucursalEnLaUrl();

  // Estilo visual del local en todas las pantallas, incluida la carta pública.
  useSharedSkin(style);

  // Colores, letras y logo del servicio, en cada pantalla desde el arranque.
  // La carta de un restaurante puede imponer sus propias letras encima.
  useMarcaGlobal(seccionDeRuta(pathname));

  // Modo offline: guarda la app en el equipo para que abra sin internet.
  useEffect(() => {
    registerOfflineApp();
    if (!isStaffEntryRoute(window.location.pathname)) {
      // El local que venía en el enlace manda: queda fijado para las siguientes
      // pantallas (panel del jefe, cocina, caja).
      fijarSucursalDeLaUrl();
      // …y en cuanto responde la base se confirma que ese local existe y está
      // activo; si no, se deshace para no quedar en un estado inconsistente.
      void fijarSucursalDeLaUrlVerificada().then((ok) => {
        if (!ok && sucursalDeLaUrl()) {
          salirDeSucursal();
          toast.error("Ese local no existe o está desactivado.");
        }
      });
    }
    // Cambiar de local limpia también las cachés persistentes, no sólo la
    // memoria de la pestaña.
    (window as unknown as { __queryClient?: unknown }).__queryClient = queryClient;
  }, [queryClient]);

  return (
    <InstallAppProvider>
      <AuthProvider>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <LogsTracker />
        <Outlet />
        {SAAS_BRANDED_PATHS.has(pathname) ? (
          <WhatsAppFlotante
            mensaje="Hola, estoy viendo BJresto y necesito ayuda."
            etiqueta="Soporte por WhatsApp"
          />
        ) : null}
        {isCustomerFacing ? <CookieConsent /> : null}
        {isCustomerFacing ? <PublicAnalytics /> : null}
        <Toaster position="top-right" />
      </AuthProvider>
    </InstallAppProvider>
  );
}
