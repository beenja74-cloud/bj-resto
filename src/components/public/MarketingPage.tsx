import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { EntryAccessLink } from "@/components/pos/EntryAccessLink";
import { BJRESTO_SAAS_ISOTIPO_SIZE, BJRESTO_SAAS_ISOTIPO_URL } from "@/components/brand-assets";
import { PublicFooter } from "@/components/public/PublicFooter";

export function MarketingPage({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-ink/10">
        <nav
          className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8"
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
          <div className="hidden items-center gap-5 text-xs font-bold md:flex">
            <Link
              to="/elproducto"
              activeProps={{ className: "text-coral" }}
              className="hover:text-coral"
            >
              El producto
            </Link>
            <Link
              to="/tumarca"
              activeProps={{ className: "text-coral" }}
              className="hover:text-coral"
            >
              Tu marca
            </Link>
            <Link
              to="/acerca-de"
              activeProps={{ className: "text-coral" }}
              className="hover:text-coral"
            >
              Quiénes somos
            </Link>
            <Link
              to="/preguntasfrecuentes"
              activeProps={{ className: "text-coral" }}
              className="hover:text-coral"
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
