import { ArrowRight, Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { EntryAccessLink } from "@/components/pos/EntryAccessLink";
import { BJRESTO_SAAS_ISOTIPO_SIZE, BJRESTO_SAAS_ISOTIPO_URL } from "@/components/brand-assets";
import { PublicFooter } from "@/components/public/PublicFooter";

export function MarketingPage({ children }: { children: ReactNode }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <main className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-ink/10">
        <nav
          className="relative mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8"
          aria-label="Navegación principal"
        >
          <Link
            to="/presentacion"
            className="flex min-w-0 shrink-0 items-center gap-2 font-display text-lg font-bold"
          >
            <img
              src={BJRESTO_SAAS_ISOTIPO_URL}
              {...BJRESTO_SAAS_ISOTIPO_SIZE}
              decoding="async"
              fetchPriority="high"
              alt=""
              aria-hidden="true"
              className="size-8 shrink-0 object-contain"
            />{" "}
            BJresto
          </Link>
          <button
            type="button"
            className="grid size-10 place-items-center rounded-xl border-2 border-ink bg-card md:hidden"
            aria-expanded={mobileNavOpen}
            aria-controls="marketing-mobile-nav"
            aria-label={mobileNavOpen ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            {mobileNavOpen ? (
              <X className="size-5" aria-hidden />
            ) : (
              <Menu className="size-5" aria-hidden />
            )}
          </button>
          <div
            id="marketing-mobile-nav"
            aria-hidden={!mobileNavOpen}
            className={`marketing-mobile-nav${mobileNavOpen ? " is-open" : ""} order-3 w-full flex-col gap-1 border-t border-ink/10 pt-3 text-xs font-bold md:order-none md:flex md:w-auto md:flex-row md:items-center md:gap-5 md:border-0 md:pt-0`}
          >
            <Link
              to="/elproducto"
              activeProps={{ className: "text-coral" }}
              className="hover:text-coral"
              onClick={() => setMobileNavOpen(false)}
            >
              El producto
            </Link>
            <Link
              to="/tumarca"
              activeProps={{ className: "text-coral" }}
              className="hover:text-coral"
              onClick={() => setMobileNavOpen(false)}
            >
              Tu marca
            </Link>
            <Link
              to="/retornodeinversion"
              activeProps={{ className: "text-coral" }}
              className="hover:text-coral"
            >
              Retorno de inversión
            </Link>
            <Link
              to="/acerca-de"
              activeProps={{ className: "text-coral" }}
              className="hover:text-coral"
              onClick={() => setMobileNavOpen(false)}
            >
              Quiénes somos
            </Link>
            <Link
              to="/preguntasfrecuentes"
              activeProps={{ className: "text-coral" }}
              className="hover:text-coral"
              onClick={() => setMobileNavOpen(false)}
            >
              Preguntas frecuentes
            </Link>
          </div>
          <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
            <EntryAccessLink />
            <Link
              to="/demo"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-lime px-3 py-2 text-xs font-bold text-ink shadow-[3px_3px_0_0_var(--color-ink)] transition-transform hover:-translate-y-0.5"
            >
              Solicitar demo <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </nav>
      </header>
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-16">{children}</div>
      <PublicFooter />
    </main>
  );
}
