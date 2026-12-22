import { createFileRoute } from "@tanstack/react-router";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";
import { MarketingPage } from "@/components/public/MarketingPage";
import { faqItems } from "@/components/public/marketing-content";
import { ProductFaq } from "./presentacion";

const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/preguntasfrecuentes")({
  head: () => ({
    meta: [
      { title: "Preguntas frecuentes sobre BJresto | Restaurantes" },
      {
        name: "description",
        content:
          "Encuentra respuestas sobre carta QR, pedidos, cocina, caja, inventario, reservas y multi-sucursal en BJresto, el software de gestión para restaurantes.",
      },
      {
        name: "keywords",
        content:
          "preguntas frecuentes BJresto, software para restaurantes, sistema de gestión gastronómica, POS para restaurantes",
      },
      { property: "og:type", content: "website" },
      { property: "og:title", content: "Preguntas frecuentes sobre BJresto | Restaurantes" },
      {
        property: "og:description",
        content:
          "Encuentra respuestas sobre carta QR, pedidos, cocina, caja, inventario, reservas y multi-sucursal en BJresto, el software de gestión para restaurantes.",
      },
      { property: "og:url", content: "https://bjresto.com/preguntasfrecuentes" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Preguntas frecuentes sobre BJresto | Restaurantes" },
      {
        name: "twitter:description",
        content:
          "Encuentra respuestas sobre carta QR, pedidos, cocina, caja, inventario, reservas y multi-sucursal en BJresto, el software de gestión para restaurantes.",
      },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://bjresto.com/preguntasfrecuentes" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqItems.map(({ question, answer }) => ({
            "@type": "Question",
            name: question,
            acceptedAnswer: { "@type": "Answer", text: answer },
          })),
        }),
      },
    ],
  }),
  component: FaqPage,
});

function FaqPage() {
  return (
    <MarketingPage>
      <article>
        <header className="max-w-3xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-coral">
            Centro de ayuda comercial
          </p>
          <h1 className="mt-3 font-display text-5xl font-bold leading-[0.95] sm:text-7xl">
            Preguntas frecuentes sobre BJresto para restaurantes.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink/70 sm:text-lg">
            Respuestas claras para dueños, administradores y equipos de restaurantes, cafés y bares
            que buscan ordenar su operación.
          </p>
        </header>
        <section className="mt-10" aria-labelledby="faq-title">
          <ProductFaq />
        </section>
      </article>
    </MarketingPage>
  );
}
