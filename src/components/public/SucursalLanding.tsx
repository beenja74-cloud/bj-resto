import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  Instagram,
  Menu,
  MapPin,
  MapPinned,
  Navigation,
  Plus,
  RefreshCw,
  ShoppingCart,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  esSuperadminSaas,
  fetchPanel,
  fetchSucursalesPublicas,
  type SucursalPublica,
} from "@/lib/saas";

import { bdmLoungeAssets } from "@/lib/bdm-lounge-assets";
import {
  addPublicOrderLine,
  removePublicOrderLine,
  readPublicOrderCart,
  writePublicOrderCart,
  type PublicOrderCartLine,
} from "@/lib/public-order-cart";
import { BdmPublicOrderModal } from "./BdmPublicOrderModal";
import { LocalAgenda } from "./LocalAgenda";
import { ClienteClubRegistro } from "./ClienteClubRegistro";
import { SeasonalBanner } from "./SeasonalBanner";

const bdmHighlights = [
  {
    name: "BDM Sour 2x",
    description: "Dos sour para brindar sin apuro.",
    price: "$9.000",
    priceValue: 9000,
    image: "/assets/bdm-lounge/product-3d504a6e59e06f54c9e23e8b3838ceb1.webp",
  },
  {
    name: "Maqui Sour",
    description: "Pisco, limón y maqui: fresco, sedoso y cítrico.",
    price: "$6.000",
    priceValue: 6000,
    image: "/assets/bdm-lounge/product-93b64132ef37c782b9f0c08c00992d78.webp",
  },
  {
    name: "Mule Patagónico",
    description: "Gin, limón, ginger beer y syrup de maqui.",
    price: "$8.000",
    priceValue: 8000,
    image: "/assets/bdm-lounge/product-41f8141e47a0f5f8ac1571db3e9cce91.webp",
  },
];

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || ""
  );
}

function LandingSkeleton() {
  return (
    <div
      className="min-h-screen bg-canvas px-4 py-5 sm:px-8"
      aria-busy="true"
      aria-label="Cargando información del local"
    >
      <div className="mx-auto max-w-6xl animate-pulse space-y-10">
        <div className="flex justify-between">
          <div className="h-9 w-20 rounded-full bg-ink/10" />
          <div className="h-4 w-28 rounded bg-ink/10" />
        </div>
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div className="space-y-5">
            <div className="h-14 w-48 rounded-2xl bg-ink/10" />
            <div className="h-32 max-w-xl rounded-2xl bg-ink/10" />
            <div className="h-16 max-w-lg rounded-xl bg-ink/10" />
            <div className="h-12 w-44 rounded-xl bg-ink/10" />
          </div>
          <div className="aspect-[1.15] rounded-[1.75rem] bg-ink/10" />
        </div>
      </div>
      <p className="mt-8 text-center text-sm text-ink/60">Cargando la experiencia del local…</p>
    </div>
  );
}

export function SucursalLanding({ sucursal }: { sucursal: string }) {
  const [local, setLocal] = useState<SucursalPublica | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let alive = true;
    const preview = new URLSearchParams(window.location.search).get("preview") === "1";
    const cargar = async () => {
      try {
        const items =
          preview && (await esSuperadminSaas())
            ? (await fetchPanel()).map((item) => ({
                slug: item.slug,
                nombre: item.nombre,
                restaurante: item.restaurante,
                restaurante_id: item.restaurante_id,
                activa: item.activa,
                archivada: item.archivada,
                restaurante_archivado: item.restaurante_archivado,
                dia_pagado: item.dia_pagado,
                logo_url: item.logo_url,
                color: item.color,
                direccion: item.direccion,
                comuna: item.comuna,
                portada_visible: item.portada_visible,
                portada_orden: 0,
                fuente_titulos: item.fuente_titulos,
                fuente_texto: item.fuente_texto,
                landing_titulo: item.landing_titulo,
                landing_bajada: item.landing_bajada,
                landing_insignia: item.landing_insignia,
                landing_tarjeta_titulo: item.landing_tarjeta_titulo,
                landing_tarjeta_bajada: item.landing_tarjeta_bajada,
                landing_fondo_url: item.landing_fondo_url,
                landing_fondo_color: item.landing_fondo_color,
                landing_mostrar_otros: item.landing_mostrar_otros,
              }))
            : await fetchSucursalesPublicas();
        if (!alive) return;
        const found = items.find((item) => item.slug === sucursal) ?? null;
        setLocal(found && (preview || (found.activa && found.portada_visible)) ? found : null);
      } catch {
        if (alive) setLoadError(true);
      } finally {
        if (alive) setLoaded(true);
      }
    };
    void cargar();
    return () => {
      alive = false;
    };
  }, [sucursal]);

  useEffect(() => {
    if (!local || typeof document === "undefined") return;
    const preview = new URLSearchParams(window.location.search).get("preview") === "1";
    if (preview) {
      document.querySelector('meta[name="robots"]')?.setAttribute("content", "noindex, nofollow");
      document.title = `${local.restaurante} · Previsualización privada`;
    }
  }, [local]);

  if (!loaded) {
    return <LandingSkeleton />;
  }

  if (loadError) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-6 text-center text-ink">
        <div className="max-w-md space-y-5">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl border-2 border-ink bg-coral text-canvas">
            <RefreshCw className="size-6" />
          </div>
          <h1 className="font-display text-3xl font-bold">No pudimos cargar este local</h1>
          <p className="text-sm leading-relaxed text-ink/65">
            Revisa tu conexión e inténtalo nuevamente. Si el problema continúa, vuelve a abrir el
            enlace en unos minutos.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-lime px-4 py-3 text-sm font-bold shadow-[3px_3px_0_0_var(--color-ink)]"
          >
            <RefreshCw className="size-4" /> Intentar de nuevo
          </button>
        </div>
      </div>
    );
  }

  if (!local) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-6 text-center text-ink">
        <div className="max-w-sm space-y-4">
          <h1 className="font-display text-3xl font-bold">No encontramos este local</h1>
          <p className="text-sm leading-relaxed text-ink/60">
            El enlace puede estar desactualizado o la sucursal ya no está publicada.
          </p>
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-lime px-4 py-3 text-sm font-bold shadow-[3px_3px_0_0_var(--color-ink)]"
          >
            <ArrowLeft className="size-4" /> Volver
          </button>
        </div>
      </div>
    );
  }

  const isBdm = sucursal === "bdm-lounge";
  const highlights = isBdm ? bdmHighlights : [];
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: local.restaurante,
    branchCode: local.nombre,
    url: typeof window === "undefined" ? `/restaurante/${sucursal}` : window.location.href,
    image: isBdm
      ? "https://bjresto.com/assets/bdm-lounge/product-3d504a6e59e06f54c9e23e8b3838ceb1.webp"
      : local.logo_url || "/marketing/carta-real-demo.webp",
    address: {
      "@type": "PostalAddress",
      streetAddress: local.direccion || undefined,
      addressLocality: local.comuna || undefined,
      addressCountry: "CL",
    },
    hasMenu:
      typeof window === "undefined"
        ? `/carta/${sucursal}`
        : `${window.location.origin}/carta/${sucursal}`,
    ...(isBdm
      ? {
          telephone: "+56 9 9413 6698",
          sameAs: ["https://www.instagram.com/bdmlounge/"],
          servesCuisine: ["Coctelería", "Cocina para compartir"],
        }
      : {}),
  };

  if (isBdm) {
    return <BdmLanding local={local} sucursal={sucursal} structuredData={structuredData} />;
  }

  return (
    <main
      className="landing-page relative min-h-screen overflow-hidden bg-canvas text-ink"
      style={local.landing_fondo_color ? { backgroundColor: local.landing_fondo_color } : undefined}
    >
      {local.landing_fondo_url && (
        <div className="landing-backdrop" aria-hidden="true">
          <img className="landing-backdrop__static" src={local.landing_fondo_url} alt="" />
          <div className="landing-backdrop__veil" />
        </div>
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <SeasonalBanner surface="landing" slug={sucursal} />
      <ClienteClubRegistro slug={sucursal} />

      <section className="relative z-10 mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-5 sm:px-8 sm:pb-20 sm:pt-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
        <div>
          <div className="mb-7 inline-flex max-w-full items-center gap-3 rounded-2xl border-2 border-ink bg-card px-3 py-2 shadow-[4px_4px_0_0_var(--color-ink)]">
            {local.logo_url ? (
              <img
                src={local.logo_url}
                alt={`Logo de ${local.restaurante}`}
                className="size-12 shrink-0 rounded-xl border-2 border-ink bg-white object-contain p-1"
              />
            ) : (
              <span className="grid size-12 shrink-0 place-items-center rounded-xl border-2 border-ink bg-butter font-display text-lg font-bold">
                {initials(local.restaurante)}
              </span>
            )}
            <span className="min-w-0">
              <strong className="block truncate font-display text-base">{local.restaurante}</strong>
              <span className="block truncate text-xs text-ink/60">{local.nombre}</span>
            </span>
          </div>
          <h1 className="max-w-2xl font-display text-[clamp(2.8rem,11vw,5.7rem)] font-bold leading-[0.92] tracking-[-0.055em]">
            {local.landing_titulo || "La noche se sirve para compartir."}
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-ink/75 sm:text-lg">
            {local.landing_bajada ||
              "Revisa la carta, encuentra tu próximo favorito y ven a disfrutar el momento."}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              to="/carta/$sucursal"
              params={{ sucursal }}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-ink px-5 py-3 text-sm font-bold text-canvas shadow-[4px_4px_0_0_var(--color-coral)] transition-transform hover:-translate-y-0.5"
            >
              Ver carta <ArrowRight className="size-4" />
            </Link>
            <a
              href="#ubicacion"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-card px-5 py-3 text-sm font-bold"
            >
              Cómo llegar <Navigation className="size-4" />
            </a>
          </div>
          <div className="mt-8 grid gap-2 text-xs font-semibold text-ink/70 sm:flex sm:flex-wrap sm:gap-4">
            {(local.direccion || local.comuna) && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5 text-coral" />
                {[local.direccion, local.comuna].filter(Boolean).join(", ")}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-3.5 text-coral" />
              Consulta disponibilidad en vivo
            </span>
          </div>
        </div>

        <div className="relative min-w-0">
          <div className="absolute -right-1 -top-4 z-10 rounded-full border-2 border-ink bg-lime px-3 py-2 text-[10px] font-bold shadow-[3px_3px_0_0_var(--color-ink)] sm:-right-3">
            Atendiendo hoy
          </div>
          <div className="landing-menu-card overflow-hidden rounded-[1.75rem] border-2 border-ink bg-butter shadow-[7px_7px_0_0_var(--color-ink)]">
            <div className="relative aspect-[1.15] overflow-hidden border-b-2 border-ink bg-card">
              <img
                src={
                  isBdm
                    ? "/assets/bdm-lounge/bdm-lounge-cover.webp"
                    : local.landing_fondo_url || "/marketing/carta-real-demo.webp"
                }
                alt="Ambiente del local"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 text-canvas sm:bottom-5 sm:left-6">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-butter">
                  Carta pública
                </p>
                <p className="mt-1 font-display text-2xl font-bold leading-tight sm:text-3xl">
                  {local.landing_tarjeta_titulo || "Tu próxima salida empieza aquí"}
                </p>
              </div>
            </div>
            <div className="grid gap-3 bg-card p-4 sm:p-5">
              <p className="text-sm leading-relaxed text-ink/65">
                {local.landing_tarjeta_bajada ||
                  "Mira la carta completa, precios y disponibilidad antes de venir."}
              </p>
              <Link
                to="/carta/$sucursal"
                params={{ sucursal }}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-butter px-4 py-3 text-sm font-bold"
              >
                Abrir carta digital <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section
        className="relative z-10 mx-auto max-w-6xl px-4 pb-14 sm:px-8 sm:pb-20"
        aria-labelledby="guia-title"
      >
        <div className="rounded-[1.5rem] border-2 border-ink bg-card p-5 sm:p-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-coral">
                Guía rápida
              </p>
              <h2 id="guia-title" className="mt-2 font-display text-2xl font-bold sm:text-3xl">
                Así funciona tu visita
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-ink/65">
              Todo lo importante está a un toque: carta, disponibilidad y reservas.
            </p>
          </div>
          <ol className="mt-7 grid gap-5 sm:grid-cols-3">
            <li className="flex gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-butter font-display font-bold">
                1
              </span>
              <div>
                <h3 className="font-display font-bold">Explora la carta</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink/65">
                  Mira platos, precios y opciones para compartir.
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lime font-display font-bold">
                2
              </span>
              <div>
                <h3 className="font-display font-bold">Elige tu plan</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink/65">
                  Revisa promociones y eventos antes de venir.
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sky font-display font-bold">
                3
              </span>
              <div>
                <h3 className="font-display font-bold">Ven a compartir</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink/65">
                  Guarda la dirección o solicita una reserva.
                </p>
              </div>
            </li>
          </ol>
        </div>
      </section>

      {highlights.length > 0 && (
        <section
          className="relative z-10 border-y-2 border-ink/15 bg-card/90 px-4 py-14 backdrop-blur-sm sm:px-8 sm:py-20"
          aria-labelledby="favoritos-title"
        >
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2
                  id="favoritos-title"
                  className="font-display text-3xl font-bold tracking-tight sm:text-4xl"
                >
                  Favoritos para empezar
                </h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink/65 sm:text-base">
                  Una pequeña muestra de la barra de BDM Lounge. La carta completa tiene mucho más
                  para compartir.
                </p>
              </div>
              <Link
                to="/carta/$sucursal"
                params={{ sucursal }}
                className="inline-flex items-center gap-2 text-sm font-bold underline underline-offset-4"
              >
                Ver todo <ArrowRight className="size-4" />
              </Link>
            </div>
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {highlights.map((item) => (
                <article
                  key={item.name}
                  className="group overflow-hidden rounded-2xl border-2 border-ink bg-canvas"
                >
                  <div className="aspect-[1.18] overflow-hidden bg-butter">
                    <img
                      src={item.image}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display text-lg font-bold leading-tight">{item.name}</h3>
                      <span className="shrink-0 text-sm font-bold text-coral">{item.price}</span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-ink/65">{item.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      <section
        id="visita"
        className="relative z-10 mx-auto grid max-w-6xl gap-6 px-4 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:items-start"
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-coral">Antes de venir</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Todo lo que necesitas para decidir.
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border-2 border-ink bg-card p-5">
            <MapPin className="size-5 text-coral" />
            <h3 className="mt-6 font-display text-lg font-bold">Encuentra el local</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink/65">
              {[local.direccion, local.comuna].filter(Boolean).join(", ") ||
                "Revisa la ubicación y ven a compartir."}
            </p>
          </div>
          <div className="rounded-2xl border-2 border-ink bg-card p-5">
            <CalendarDays className="size-5 text-coral" />
            <h3 className="mt-6 font-display text-lg font-bold">Planifica tu salida</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink/65">
              Mira la agenda, promociones y solicita una reserva si quieres asegurar tu momento.
            </p>
          </div>
        </div>
      </section>
      <LocalAgenda slug={sucursal} />
    </main>
  );
}

export default SucursalLanding;

function BdmLanding({
  local,
  sucursal,
  structuredData,
}: {
  local: SucursalPublica;
  sucursal: string;
  structuredData: Record<string, unknown>;
}) {
  const mapUrl =
    "https://www.google.com/maps/search/?api=1&query=BDM+Lounge%2C+Av.+Alemania+258%2C+Los+Angeles%2C+Chile";
  const [pedido, setPedido] = useState<PublicOrderCartLine[]>([]);
  const [pedidoModalAbierto, setPedidoModalAbierto] = useState(false);
  const [landingVariant, setLandingVariant] = useState("editorial");
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);

  useEffect(() => {
    const variants = ["editorial", "gallery", "quiet"];
    setLandingVariant(variants[Math.floor(Math.random() * variants.length)] ?? "editorial");
  }, []);

  useEffect(() => {
    setPedido(readPublicOrderCart(sucursal));
  }, [sucursal]);

  const guardarPedido = (next: PublicOrderCartLine[]) => {
    setPedido(next);
    writePublicOrderCart(sucursal, next);
  };

  const agregarDestacado = (item: (typeof bdmHighlights)[number]) => {
    const next = addPublicOrderLine(readPublicOrderCart(sucursal), {
      name: item.name,
      unitPrice: item.priceValue,
      available: true,
    });
    guardarPedido(next);
    setPedidoModalAbierto(true);
  };

  const unidadesPedido = pedido.reduce((total, line) => total + line.qty, 0);
  const lineasModal = pedido.map((line) => {
    const highlight = bdmHighlights.find(
      (item) => item.name.localeCompare(line.name, "es-CL", { sensitivity: "base" }) === 0,
    );
    return {
      ...(line.productId ? { productId: line.productId } : {}),
      name: line.name,
      qty: line.qty,
      unitPrice: line.unitPrice ?? highlight?.priceValue ?? null,
      available: line.available ?? Boolean(highlight),
    };
  });

  return (
    <main className={`bdm-landing bdm-landing--${landingVariant}`}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <header className="bdm-header">
        <Link to="/restaurante/$sucursal" params={{ sucursal }} className="bdm-brand">
          <img
            src="/assets/bdm-lounge/bdm-lounge-logo.webp"
            alt="BDM Lounge"
            className="bdm-brand__logo"
          />
          <span className="bdm-brand__copy">
            <strong>BDM Lounge</strong>
            <small>Bar · Dining · Moments</small>
          </span>
        </Link>
        <button
          type="button"
          className="bdm-header-toggle"
          aria-expanded={headerMenuOpen}
          aria-controls="bdm-public-nav"
          aria-label={headerMenuOpen ? "Cerrar menú" : "Abrir menú"}
          onClick={() => setHeaderMenuOpen((open) => !open)}
        >
          {headerMenuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <nav
          id="bdm-public-nav"
          aria-hidden={!headerMenuOpen}
          className={`bdm-header-nav${headerMenuOpen ? " is-open" : ""}`}
          aria-label="Navegación principal"
        >
          <Link
            to="/carta/$sucursal"
            params={{ sucursal }}
            className="bdm-nav-link"
            onClick={() => setHeaderMenuOpen(false)}
          >
            Nuestra Carta
          </Link>
          <a href="#reserva" className="bdm-nav-link" onClick={() => setHeaderMenuOpen(false)}>
            Reservas
          </a>
          <a href="#club" className="bdm-nav-link" onClick={() => setHeaderMenuOpen(false)}>
            Club BDM
          </a>
          <a href="#contacto" className="bdm-nav-link" onClick={() => setHeaderMenuOpen(false)}>
            Contacto
          </a>
        </nav>
        <a href="#reserva" className="bdm-header-cta">
          Reservar <ArrowRight aria-hidden="true" className="size-4" />
        </a>
      </header>

      <section id="inicio" className="bdm-hero" aria-labelledby="bdm-hero-title">
        <div className="bdm-hero-copy">
          <p className="bdm-hero-kicker">Restaurante y bar bailable en Los Ángeles, Chile</p>
          <h1 id="bdm-hero-title" className="bdm-title font-display">
            Una noche que <span>se queda.</span>
          </h1>
          <p className="bdm-hero-lead">
            Cócteles con oficio, cocina para compartir y música para alargar la noche. BDM Lounge es
            un punto de encuentro para comer, brindar y bailar en Los Ángeles.
          </p>
          <div className="bdm-hero-actions">
            <Link
              to="/carta/$sucursal"
              params={{ sucursal }}
              className="bdm-button bdm-button--gold"
            >
              Explorar la carta <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            <a href="#reserva" className="bdm-button bdm-button--outline">
              Reserva tu mesa
            </a>
          </div>
          <div className="bdm-hero-meta">
            <span>
              <Clock3 aria-hidden="true" className="size-4" /> Miércoles a sábado · desde 18:30*
            </span>
            <span>
              <MapPin aria-hidden="true" className="size-4" /> Av. Alemania 258
            </span>
          </div>
          <p className="bdm-hero-note">
            *Hora de apertura de referencia según ficha pública de Google; confirma programación del
            día.
          </p>
        </div>
        <div
          className="bdm-hero-media"
          role="group"
          aria-label="Imágenes promocionales de BDM Lounge y coctelería"
        >
          <SeasonalBanner
            surface="landing"
            compact
            showAction={false}
            showIcon={false}
            className="bdm-seasonal-banner"
          />
          <figure className="bdm-hero-feature bdm-hero-feature--poster">
            <img
              src={bdmLoungeAssets.hero}
              alt="Afiche de BDM Lounge en Los Ángeles: Bar, Dining, Moments."
              fetchPriority="high"
              loading="eager"
              decoding="async"
              className="bdm-hero-image"
            />
          </figure>
          <div className="bdm-hero-stack">
            {bdmHighlights.slice(1).map((item) => (
              <figure key={item.name} className="bdm-hero-tile">
                <img src={item.image} alt={item.name} loading="eager" decoding="async" />
                <figcaption>{item.name}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="bdm-qualities" aria-label="La experiencia BDM">
        {[
          ["Bar", "Cócteles, sours y tragos para abrir la noche con intención."],
          ["Dining", "Burgers, pizzas, sushi y platos pensados para compartir."],
          ["Segundo piso", "Música, baile y una energía que crece cuando cae la noche."],
        ].map(([title, text]) => (
          <article key={title} className="bdm-quality">
            <h2 className="font-display">{title}</h2>
            <p>{text}</p>
          </article>
        ))}
      </section>

      <section
        id="restaurante-los-angeles"
        className="bdm-local-guide"
        aria-labelledby="bdm-local-guide-title"
      >
        <div className="bdm-local-guide-heading">
          <p className="bdm-hero-kicker">BDM Lounge · Los Ángeles, Chile</p>
          <h2 id="bdm-local-guide-title" className="bdm-section-title font-display">
            Un punto de encuentro para comer, brindar y bailar.
          </h2>
          <p>
            Si buscas un restaurante en Los Ángeles para una salida completa, BDM Lounge reúne bar,
            dining y un segundo piso en una misma experiencia. Revisa la carta, consulta la agenda y
            reserva antes de venir.
          </p>
          <div className="bdm-local-guide-links" aria-label="Explorar BDM Lounge">
            <a href="#bar-bailable">Bar bailable</a>
            <a href="#cocteleria">Coctelería</a>
            <a href="#cocina-para-compartir">Cocina para compartir</a>
            <a href="#reserva">Reservar una mesa</a>
          </div>
        </div>
        <div className="bdm-local-guide-grid">
          <article id="bar-bailable" className="bdm-local-guide-card">
            <h3 className="font-display">Bar bailable en Los Ángeles</h3>
            <p>
              BDM combina una primera parte de la noche en torno a la mesa con música y baile en el
              segundo piso. Consulta la programación del día antes de salir.
            </p>
            <a href="#agenda-local" className="bdm-text-link">
              Revisar disponibilidad <ArrowRight aria-hidden="true" className="size-4" />
            </a>
          </article>
          <article id="cocteleria" className="bdm-local-guide-card">
            <h3 className="font-display">Coctelería para abrir la noche</h3>
            <p>
              Explora sours y tragos como BDM Sour 2x, Maqui Sour y Mule Patagónico en la carta
              pública de BDM Lounge.
            </p>
            <Link to="/carta/$sucursal" params={{ sucursal }} className="bdm-text-link">
              Ver la carta <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </article>
          <article id="cocina-para-compartir" className="bdm-local-guide-card">
            <h3 className="font-display">Cocina para compartir</h3>
            <p>
              La propuesta de dining incluye burgers, pizzas, sushi y platos pensados para compartir
              mientras la noche avanza.
            </p>
            <a href="#reserva" className="bdm-text-link">
              Planificar la visita <ArrowRight aria-hidden="true" className="size-4" />
            </a>
          </article>
        </div>
      </section>

      <section id="experiencia" className="bdm-experience" aria-labelledby="bdm-experience-title">
        <div className="bdm-experience-visual bdm-experience-visual--beverages">
          <img
            src={bdmLoungeAssets.bebestibles}
            alt="Afiche de coctelería de BDM Lounge: tragos con oficio y happy hour."
            loading="lazy"
            decoding="async"
          />
        </div>
        <div className="bdm-experience-copy">
          <h2 id="bdm-experience-title" className="bdm-section-title font-display">
            Ven por un trago. Quédate por el momento.
          </h2>
          <p>
            Tragos con oficio, cocina para compartir y un segundo piso que se pone mejor. Un lugar
            para quedarse en Los Ángeles.
          </p>
          <Link to="/carta/$sucursal" params={{ sucursal }} className="bdm-text-link">
            Descubre la carta <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </section>

      <section id="destacados" className="bdm-highlights" aria-labelledby="bdm-highlights-title">
        <div className="bdm-section-heading">
          <h2 id="bdm-highlights-title" className="bdm-section-title font-display">
            Empieza por aquí.
          </h2>
          <Link to="/carta/$sucursal" params={{ sucursal }} className="bdm-text-link">
            Ver carta completa <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
        <div className="bdm-product-grid">
          {bdmHighlights.map((item) => (
            <article key={item.name} className="bdm-product">
              <div className="bdm-product-media">
                <img src={item.image} alt={item.name} loading="lazy" decoding="async" />
              </div>
              <div className="bdm-product-copy">
                <div className="bdm-product-heading">
                  <h3 className="font-display">{item.name}</h3>
                  <span>{item.price}</span>
                </div>
                <p>{item.description}</p>
                <button
                  type="button"
                  onClick={() => agregarDestacado(item)}
                  className="bdm-product-order-button"
                  aria-label={`Agregar ${item.name} al pedido`}
                >
                  <Plus aria-hidden="true" className="size-4" /> Agregar al pedido
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <ClienteClubRegistro slug={sucursal} variant="bdm" showCardLookup requireEmail />

      <section className="bdm-instagram" aria-labelledby="bdm-instagram-title">
        <div className="bdm-instagram-copy">
          <Instagram aria-hidden="true" className="bdm-instagram-icon" />
          <div>
            <h2 id="bdm-instagram-title" className="bdm-section-title font-display">
              La noche también se vive en Instagram.
            </h2>
            <p>
              Mira lo que está pasando en BDM Lounge, descubre nuevos tragos y sigue la programación
              antes de venir.
            </p>
          </div>
        </div>
        <a
          href="https://www.instagram.com/bdmlounge/"
          target="_blank"
          rel="noreferrer"
          className="bdm-button bdm-button--outline"
        >
          @bdmlounge <ArrowRight aria-hidden="true" className="size-4" />
        </a>
      </section>

      <section id="reserva" className="bdm-reservation" aria-labelledby="bdm-reservation-title">
        <div className="bdm-reservation-inner">
          <div className="bdm-reservation-copy">
            <h2 id="bdm-reservation-title" className="bdm-section-title font-display">
              Tu mesa empieza aquí.
            </h2>
            <p>
              Estamos en Avenida Alemania 258, Los Ángeles. También puedes escribirnos al 9 9413
              6698 o seguir la programación en Instagram.
            </p>
            <div className="bdm-contact-actions">
              <a
                href={mapUrl}
                target="_blank"
                rel="noreferrer"
                className="bdm-button bdm-button--dark"
              >
                Cómo llegar <Navigation aria-hidden="true" className="size-4" />
              </a>
              <a href="tel:+56994136698" className="bdm-button bdm-button--paper-outline">
                Llamar al local
              </a>
            </div>
          </div>
          <div className="bdm-agenda-panel">
            <LocalAgenda slug={sucursal} />
          </div>
        </div>
      </section>

      <section id="ubicacion" className="bdm-location" aria-labelledby="ubicacion-title">
        <div className="bdm-location-inner">
          <div className="bdm-location-copy">
            <h2 id="ubicacion-title" className="bdm-section-title font-display">
              Nos vemos en Avenida Alemania.
            </h2>
            <p>
              Av. Alemania 258, Los Ángeles. Abre la ruta en tu aplicación de mapas y llega directo
              al segundo piso de BDM.
            </p>
            <p className="bdm-location-intent">
              ¿Buscas un restaurante abierto cerca de ti en Los Ángeles? Revisa la agenda y confirma
              disponibilidad antes de salir.
            </p>
            <a
              href={mapUrl}
              target="_blank"
              rel="noreferrer"
              className="bdm-button bdm-button--gold"
            >
              <MapPinned aria-hidden="true" className="size-4" /> Abrir indicaciones
            </a>
          </div>
          <div className="bdm-map-frame">
            <iframe
              title="Mapa de ubicación de BDM Lounge"
              src="https://www.google.com/maps?q=BDM+Lounge,+Av.+Alemania+258,+Los+Angeles,+Chile&output=embed"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="bdm-map-embed"
            />
          </div>
        </div>
      </section>

      <footer id="contacto" className="bdm-footer">
        <Link to="/restaurante/$sucursal" params={{ sucursal }} className="bdm-footer-brand">
          BDM Lounge <span>Bar · Dining · Moments</span>
        </Link>
        <address>Av. Alemania 258 · Los Ángeles</address>
        <a href="tel:+56994136698">+56 9 9413 6698</a>
        <a href="https://www.instagram.com/bdmlounge/" target="_blank" rel="noreferrer">
          @bdmlounge ↗
        </a>
        <div className="bdm-footer-legal" aria-label="Información legal">
          <strong>Legal</strong>
          <Link to="/privacidad">Privacidad</Link>
          <Link to="/terminos">Términos y condiciones</Link>
          <Link to="/mayoria-de-edad">Política +18</Link>
          <Link to="/trabaja-con-nosotros">Trabaja con nosotros</Link>
          <Link to="/acerca-de">Acerca de BJresto</Link>
        </div>
      </footer>

      <nav aria-label="Acciones rápidas" className="bdm-quicknav">
        <a href="#reserva" className="bdm-quicknav-primary cta-pulse">
          <CalendarDays aria-hidden="true" className="size-4" /> Reservar
        </a>
        <Link to="/carta/$sucursal" params={{ sucursal }} className="bdm-quicknav-secondary">
          <UtensilsCrossed aria-hidden="true" className="size-4" /> Carta
        </Link>
        <button
          type="button"
          className="bdm-quicknav-cart"
          aria-label={
            unidadesPedido > 0
              ? `Abrir pedido con ${unidadesPedido} ${unidadesPedido === 1 ? "producto" : "productos"}`
              : "Abrir pedido para llevar"
          }
          onClick={() => setPedidoModalAbierto(true)}
        >
          <ShoppingCart aria-hidden="true" />{" "}
          {unidadesPedido > 0 ? `Pedido ${unidadesPedido}` : "Pedir"}
        </button>
      </nav>
      <BdmPublicOrderModal
        open={pedidoModalAbierto}
        branch={sucursal}
        menuHref={`/carta/${sucursal}`}
        whatsapp="+56994136698"
        lines={lineasModal}
        onClose={() => setPedidoModalAbierto(false)}
        onDecrease={(line) =>
          guardarPedido(removePublicOrderLine(readPublicOrderCart(sucursal), line))
        }
        onIncrease={(line) => {
          const next = addPublicOrderLine(readPublicOrderCart(sucursal), {
            ...(line.productId ? { productId: line.productId } : {}),
            name: line.name,
            ...(line.unitPrice !== null ? { unitPrice: line.unitPrice } : {}),
            available: line.available,
          });
          guardarPedido(next);
        }}
      />
    </main>
  );
}
