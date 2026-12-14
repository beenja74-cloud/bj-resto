import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Clock3, MapPin, UtensilsCrossed } from "lucide-react";
import { createElement, useEffect, useMemo, useState } from "react";
import {
  esSuperadminSaas,
  fetchPanel,
  fetchSucursalesPublicas,
  type SucursalPublica,
} from "@/lib/saas";

import { LocalAgenda } from "./LocalAgenda";
import { SeasonalBanner } from "./SeasonalBanner";

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "BJ"
  );
}

export function SucursalLanding({ sucursal }: { sucursal: string }) {
  const [local, setLocal] = useState<SucursalPublica | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [desktopParallax, setDesktopParallax] = useState(false);
  // Sólo alterna tokens ya existentes; se decide en cliente para no romper SSR/hidratación.
  const visualVariant = useMemo(() => (typeof window === "undefined" ? 0 : Math.floor(Math.random() * 3)), []);

  useEffect(() => {
    let alive = true;
    const preview = new URLSearchParams(window.location.search).get("preview") === "1";
    const cargar = async () => {
      const items =
        preview && (await esSuperadminSaas())
          ? (await fetchPanel()).map((item) => ({
              slug: item.slug,
              nombre: item.nombre,
              restaurante: item.restaurante,
              restaurante_id: item.restaurante_id,
              activa: item.activa,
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
      setLoaded(true);
    };
    void cargar();
    return () => {
      alive = false;
    };
  }, [sucursal]);

  useEffect(() => {
    if (!local?.landing_fondo_url || typeof window === "undefined") return;
    const media = window.matchMedia("(min-width: 1024px)");
    let alive = true;
    const activar = () => {
      if (!media.matches) {
        setDesktopParallax(false);
        return;
      }
      void import("img-auto-parallax/define")
        .then(() => alive && setDesktopParallax(true))
        .catch(() => setDesktopParallax(false));
    };
    activar();
    media.addEventListener("change", activar);
    return () => {
      alive = false;
      media.removeEventListener("change", activar);
    };
  }, [local?.landing_fondo_url]);

  useEffect(() => {
    if (!local || typeof document === "undefined") return;
    const preview = new URLSearchParams(window.location.search).get("preview") === "1";
    const robots = document.querySelector('meta[name="robots"]');
    if (preview) {
      if (robots) robots.setAttribute("content", "noindex, nofollow");
      document.title = `${local.restaurante} · Previsualización privada`;
    }
  }, [local]);

  if (!loaded) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas text-sm text-ink/60">
        Cargando el local…
      </div>
    );
  }

  if (!local) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-6 text-center text-ink">
        <div className="max-w-sm space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-coral">BJresto</p>
          <h1 className="font-display text-3xl font-bold">No encontramos este local</h1>
          <p className="text-sm leading-relaxed text-ink/60">
            El enlace puede estar desactualizado o la sucursal ya no está publicada.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to="/presentacion"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-lime px-4 py-3 text-sm font-bold shadow-[3px_3px_0_0_var(--color-ink)]"
            >
              <ArrowLeft className="size-4" /> Volver
            </Link>
            <Link
              to="/presentacion"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-card px-4 py-3 text-sm font-bold"
            >
              Ir al inicio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: local.restaurante,
    branchCode: local.nombre,
    url: typeof window === "undefined" ? `/restaurante/${sucursal}` : window.location.href,
    image: local.logo_url || "/marketing/carta-real-demo.webp",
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
  };

  return (
    <main className={`relative min-h-screen bg-canvas text-ink ${visualVariant === 1 ? "[&>section]:translate-y-0.5" : visualVariant === 2 ? "[&>section]:-translate-y-0.5" : ""}`} style={local.landing_fondo_color ? { backgroundColor: local.landing_fondo_color } : undefined}>
      {local.landing_fondo_url && (
        <div className={`landing-backdrop ${desktopParallax ? "landing-backdrop--parallax" : ""}`} aria-hidden="true">
          <img className="landing-backdrop__static" src={local.landing_fondo_url} alt="" />
          {desktopParallax && createElement("img-auto-parallax", {
            className: "landing-backdrop__parallax",
            src: local.landing_fondo_url,
            alt: "",
            loading: "eager",
            decoding: "async",
            renderer: "auto",
            trigger: "hover scroll",
            zoom: "auto",
            strength: "0.025",
          })}
          <div className="landing-backdrop__veil" />
        </div>
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <SeasonalBanner surface="landing" slug={sucursal} />
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2">
          <Link
            to="/presentacion"
            className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-card px-3 py-2 text-xs font-bold shadow-[3px_3px_0_0_var(--color-ink)]"
          >
            <ArrowLeft className="size-3.5" /> Inicio
          </Link>

        </div>
        <Link to="/demo" className="text-xs font-bold underline underline-offset-4">
          Conoce BJresto
        </Link>
      </nav>

      <section className="mx-auto grid max-w-6xl gap-8 px-5 pb-14 pt-8 sm:px-8 sm:pb-20 sm:pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
        <div>
          <div className="mb-6 inline-flex items-center gap-3 rounded-2xl border-2 border-ink bg-card px-3 py-2 shadow-[4px_4px_0_0_var(--color-ink)]">
            {local.logo_url ? (
              <img
                src={local.logo_url}
                alt={`Logo de ${local.restaurante}`}
                className="size-12 rounded-xl border-2 border-ink object-cover"
              />
            ) : (
              <span className="grid size-12 place-items-center rounded-xl border-2 border-ink bg-butter font-display text-lg font-bold">
                {initials(local.restaurante)}
              </span>
            )}
            <span>
              <strong className="block font-display text-base">{local.restaurante}</strong>
              <span className="text-xs text-ink/60">{local.nombre}</span>
            </span>
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-coral">
            {local.landing_insignia || "Una experiencia BJresto"}
          </p>
          <h1 className="mt-4 max-w-xl font-display text-5xl font-bold leading-[0.95] tracking-tight sm:text-7xl">
            {local.landing_titulo || "Ven por el sabor. Quédate por la experiencia."}
          </h1>
          <p className="mt-6 max-w-lg text-base leading-relaxed text-ink/70">
            {local.landing_bajada ||
              "Consulta nuestra carta, revisa disponibilidad y descubre lo que tenemos preparado para ti hoy."}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              to="/carta/$sucursal"
              params={{ sucursal }}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-ink px-5 py-3 text-sm font-bold text-canvas shadow-[4px_4px_0_0_var(--color-coral)]"
            >
              Ver carta <ArrowRight className="size-4" />
            </Link>

          </div>
          <div className="mt-8 flex flex-wrap gap-3 text-xs font-semibold text-ink/60">
            {(local.direccion || local.comuna) && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5 text-coral" />{" "}
                {[local.direccion, local.comuna].filter(Boolean).join(", ")}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-3.5 text-coral" /> Disponibilidad en vivo
            </span>
          </div>
        </div>
        <div className="relative rounded-[2rem] border-2 border-ink bg-butter p-5 shadow-[7px_7px_0_0_var(--color-ink)] sm:p-8">
          <div className="absolute -right-3 -top-4 rounded-full border-2 border-ink bg-lime px-3 py-2 text-[10px] font-bold shadow-[3px_3px_0_0_var(--color-ink)]">
            Atendiendo hoy
          </div>
          <div className="grid min-h-[300px] place-items-center rounded-[1.5rem] border-2 border-ink/20 bg-card p-8 text-center">
            <div>
              <UtensilsCrossed className="mx-auto size-16 text-coral" />
              <p className="mt-5 font-display text-3xl font-bold">
                {local.landing_tarjeta_titulo || "Tu mesa empieza aquí."}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-ink/60">
                {local.landing_tarjeta_bajada ||
                  "Carta digital, disponibilidad y una experiencia más simple para tu visita."}
              </p>
            </div>
          </div>
        </div>
      </section>
      <LocalAgenda slug={sucursal} />
    </main>
  );
}

export default SucursalLanding;
