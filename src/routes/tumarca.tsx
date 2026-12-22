import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";
import { MarketingPage } from "@/components/public/MarketingPage";
import { differentiators } from "@/components/public/marketing-content";
import { BrandScreen, SlideHeading } from "./presentacion";

const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/tumarca")({
  head: () => ({
    meta: [
      { title: "Carta digital QR para restaurantes | BJresto" },
      {
        name: "description",
        content:
          "Crea una carta digital QR para tu restaurante con tu logo, colores, fotos, categorías, precios y promociones. Personaliza la experiencia de cada local.",
      },
      {
        name: "keywords",
        content:
          "carta digital QR, menú QR para restaurantes, carta digital para restaurantes, carta online personalizada",
      },
      { property: "og:type", content: "website" },
      { property: "og:title", content: "Carta digital QR para restaurantes | BJresto" },
      {
        property: "og:description",
        content:
          "Crea una carta digital QR para tu restaurante con tu logo, colores, fotos, categorías, precios y promociones. Personaliza la experiencia de cada local.",
      },
      { property: "og:url", content: "https://bjresto.com/tumarca" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Carta digital QR para restaurantes | BJresto" },
      {
        name: "twitter:description",
        content:
          "Crea una carta digital QR para tu restaurante con tu logo, colores, fotos, categorías, precios y promociones. Personaliza la experiencia de cada local.",
      },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://bjresto.com/tumarca" }],
  }),
  component: BrandPage,
});

function BrandPage() {
  return (
    <MarketingPage>
      <article>
        <header className="max-w-3xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-coral">
            Tu marca dentro del producto
          </p>
          <h1 className="mt-3 font-display text-5xl font-bold leading-[0.95] sm:text-7xl">
            Carta digital QR con la identidad de tu restaurante.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink/70 sm:text-lg">
            Cada local puede tener su identidad, su carta, sus reglas y su ritmo. BJresto adapta la
            tecnología al negocio, no al revés.
          </p>
        </header>
        <section
          className="mt-10 grid items-center gap-10 lg:grid-cols-[0.85fr_1.15fr]"
          aria-labelledby="marca-identidad"
        >
          <div>
            <SlideHeading
              eyebrow="Experiencia reconocible"
              title="La carta digital debe sentirse como tu restaurante."
              text="Usa logo, portada, colores, tipografías, fotos, categorías, precios, disponibilidad, eventos y promociones para construir una experiencia coherente."
            />
            <ul className="mt-6 space-y-3">
              {differentiators.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm font-semibold">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 border-ink bg-lime">
                    <Check className="size-3" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <Link
              to="/demo"
              className="mt-7 inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-ink px-4 py-3 text-sm font-bold text-canvas shadow-[4px_4px_0_0_var(--color-coral)]"
            >
              Personalizar mi experiencia <ArrowRight className="size-4" />
            </Link>
          </div>
          <BrandScreen />
        </section>
      </article>
    </MarketingPage>
  );
}
