import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";
import { MarketingPage } from "@/components/public/MarketingPage";
import { featureCards } from "@/components/public/marketing-content";
import { SlideHeading } from "./presentacion";

const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/elproducto")({
  head: () => ({
    meta: [
      { title: "Sistema de gestión para restaurantes | BJresto" },
      {
        name: "description",
        content:
          "Conecta carta digital QR, pedidos, cocina, caja e inventario en un sistema de gestión para restaurantes, cafés y bares. Conoce BJresto y solicita una demo.",
      },
      {
        name: "keywords",
        content:
          "software de gestión para restaurantes, sistema para restaurantes, POS para restaurantes, pedidos y cocina",
      },
      { property: "og:type", content: "website" },
      { property: "og:title", content: "Sistema de gestión para restaurantes | BJresto" },
      {
        property: "og:description",
        content:
          "Conecta carta digital QR, pedidos, cocina, caja e inventario en un sistema de gestión para restaurantes, cafés y bares. Conoce BJresto y solicita una demo.",
      },
      { property: "og:url", content: "https://bjresto.com/elproducto" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Sistema de gestión para restaurantes | BJresto" },
      {
        name: "twitter:description",
        content:
          "Conecta carta digital QR, pedidos, cocina, caja e inventario en un sistema de gestión para restaurantes, cafés y bares. Conoce BJresto y solicita una demo.",
      },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://bjresto.com/elproducto" }],
  }),
  component: ProductPage,
});

function ProductPage() {
  return (
    <MarketingPage>
      <article>
        <header className="max-w-3xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-coral">
            El producto BJresto
          </p>
          <h1 className="mt-3 font-display text-5xl font-bold leading-[0.95] sm:text-7xl">
            Sistema de gestión para restaurantes, del pedido a la caja.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink/70 sm:text-lg">
            La carta pública alimenta el pedido. El pedido alimenta la cocina. La cocina alimenta la
            caja. Cada paso conserva el contexto para que tu equipo trabaje con claridad.
          </p>
        </header>
        <section
          className="mt-10 grid items-center gap-8 lg:grid-cols-2"
          aria-labelledby="producto-operacion"
        >
          <div>
            <SlideHeading
              eyebrow="Una sola operación"
              title="La experiencia del cliente y la del equipo dejan de competir."
              text="BJresto reúne las herramientas que necesitas para vender, producir, cobrar y entender el turno desde un mismo sistema."
            />
            <Link
              to="/demo"
              className="mt-6 inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-ink px-4 py-3 text-sm font-bold text-canvas shadow-[4px_4px_0_0_var(--color-coral)]"
            >
              Solicitar una demo <ArrowRight className="size-4" />
            </Link>
          </div>
          <figure className="overflow-hidden rounded-2xl border-2 border-ink bg-white shadow-[8px_8px_0_0_var(--color-lime)]">
            <img
              src="/assets/producto/dashboard-bjresto-real.webp"
              alt="Dashboard real de BJresto: ventas, cobros, propinas, métodos de pago y desempeño del equipo en tiempo real."
              className="block h-auto w-full"
              width={2048}
              height={1146}
              loading="lazy"
              decoding="async"
            />
            <figcaption className="border-t-2 border-ink/10 px-4 py-3 text-xs font-medium text-ink/65 sm:px-5">
              Así se ve BJresto por dentro: la operación y los números del turno, en un solo lugar.
            </figcaption>
          </figure>
        </section>
        <section className="mt-10 grid gap-3 md:grid-cols-3" aria-label="Beneficios del producto">
          {featureCards.map(({ icon: Icon, eyebrow, title, text, tone }) => (
            <div key={title} className={`rounded-xl border-2 border-ink p-4 ${tone}`}>
              <Icon className="size-6" aria-hidden />
              <p className="mt-5 text-[9px] font-bold uppercase tracking-[0.18em] text-ink/55">
                {eyebrow}
              </p>
              <h2 className="mt-1.5 font-display text-lg font-bold leading-tight">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink/65">{text}</p>
            </div>
          ))}
        </section>
      </article>
    </MarketingPage>
  );
}
