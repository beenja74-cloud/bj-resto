import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";
import { MarketingPage } from "@/components/public/MarketingPage";
import { differentiatorCards } from "@/components/public/marketing-content";

const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/diferencia")({
  head: () => ({
    meta: [
      { title: "La diferencia de BJresto | Operación para restaurantes" },
      {
        name: "description",
        content:
          "Descubre cómo BJresto mantiene el contexto por sucursal, separa roles y conecta toda la operación gastronómica.",
      },
      {
        name: "keywords",
        content:
          "ventajas software restaurantes, operación por sucursal, roles restaurante, datos gastronómicos",
      },
      { name: "robots", content: "index, follow" },
      { property: "og:title", content: "Menos fricción para la operación del restaurante" },
      {
        property: "og:description",
        content: "Carta, pedidos, cocina, caja e inventario trabajando sobre el mismo contexto.",
      },
      { property: "og:url", content: "https://bjresto.com/diferencia" },
      { property: "og:image", content: socialImage },
    ],
    links: [{ rel: "canonical", href: "https://bjresto.com/diferencia" }],
  }),
  component: DifferencePage,
});

function DifferencePage() {
  return (
    <MarketingPage>
      <article>
        <header className="max-w-3xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-coral">
            Lo que no encuentras junto
          </p>
          <h1 className="mt-3 font-display text-5xl font-bold leading-[0.95] sm:text-7xl">
            Un restaurante no necesita más dashboards. Necesita menos fricción.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink/70 sm:text-lg">
            La diferencia de BJresto es que la misma sucursal mantiene su contexto desde el QR hasta
            el cierre de caja, con seguridad y claridad para cada rol.
          </p>
        </header>
        <figure className="mt-8 overflow-hidden rounded-2xl border-2 border-ink">
          <img
            src="/marketing/diferencia-operacion-conectada.webp"
            alt="Encargada revisa la operación mientras cocina y salón atienden el servicio"
            loading="lazy"
            decoding="async"
            width={1800}
            height={1012}
            className="aspect-[16/9] w-full object-cover"
          />
        </figure>
        <section
          className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          aria-label="Diferenciadores de BJresto"
        >
          {differentiatorCards.map(({ icon: Icon, label, description }) => (
            <article
              key={label}
              className="rounded-xl border-2 border-ink bg-card p-5 shadow-[3px_3px_0_0_var(--color-ink)]"
            >
              <Icon className="size-6 text-coral" aria-hidden />
              <h2 className="mt-6 font-display text-lg font-bold">{label}</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink/65">{description}</p>
            </article>
          ))}
        </section>
        <Link
          to="/demo"
          className="mt-10 inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-ink px-5 py-3 text-sm font-bold text-canvas shadow-[4px_4px_0_0_var(--color-coral)]"
        >
          Ver BJresto en acción <ArrowRight className="size-4" />
        </Link>
      </article>
    </MarketingPage>
  );
}
