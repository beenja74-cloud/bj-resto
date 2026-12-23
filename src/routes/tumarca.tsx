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
            Tu negocio tendrá una vitrina digital propia y una carta con tu logo, colores y fotos.
            BJresto gestiona tu restaurante, bar o café desde dentro hacia afuera: organización,
            pedidos, comandas, precios y caja conectados con lo que tus clientes ven en línea.
          </p>
        </header>
        <section
          className="mt-10 grid items-center gap-10 lg:grid-cols-[0.85fr_1.15fr]"
          aria-label="Personalización de la carta y la marca del restaurante"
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
        <section className="mt-14" aria-label="Ejemplos de carta digital y landing personalizada">
          <SlideHeading
            eyebrow="La vitrina digital de tu negocio"
            title="Tu landing y tu carta, con el sello de tu local."
            text="Muestra quién eres, qué ofreces y qué está pasando: una landing para conocer tu negocio y una carta digital personalizada que se actualiza junto con tu operación."
          />
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              {
                src: "/marketing/presentacion-marca.webp",
                alt: "Presentación visual de platos y bebidas con identidad de restaurante",
                title: "Una carta que se reconoce como tuya",
                text: "Logo, portada, fotos, categorías, precios y promociones con una identidad coherente.",
              },
              {
                src: "/marketing/presentacion-marca-detalle.webp",
                alt: "Detalle de una carta digital personalizada para restaurante",
                title: "Productos listos para descubrir",
                text: "Una experiencia clara desde el QR, pensada para que tus clientes exploren la oferta.",
              },
              {
                src: "/marketing/tumarca-ramen-bambu.webp",
                alt: "Ejemplo de página y carta para un restaurante de ramen",
                title: "Tu negocio también tiene una landing",
                text: "Comparte tu propuesta, novedades y datos para que nuevos clientes conozcan el local.",
              },
            ].map((item) => (
              <figure
                key={item.title}
                className="overflow-hidden rounded-2xl border-2 border-ink bg-card shadow-[4px_4px_0_0_var(--color-ink)]"
              >
                <img
                  src={item.src}
                  alt={item.alt}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] w-full object-cover"
                />
                <figcaption className="p-4">
                  <h3 className="font-display text-lg font-bold">{item.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink/65">{item.text}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
        <section className="mt-16" aria-label="Planes y precios de BJresto">
          <SlideHeading
            eyebrow="Precios transparentes"
            title="Elige cómo quieres mostrar tu negocio."
            text="Valores mensuales en pesos chilenos. Se emite factura electrónica y se agrega IVA."
          />
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <article className="rounded-2xl border-2 border-ink bg-card p-6 shadow-[4px_4px_0_0_var(--color-ink)]">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-ink/55">
                Plan Básico
              </p>
              <p className="mt-2 font-display text-4xl font-bold">
                $12.766 <span className="text-sm font-semibold">+ IVA / mes</span>
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink/65">
                Para partir con carta digital y landing de tu negocio.
              </p>
              <ul className="mt-5 space-y-2 text-sm font-semibold">
                <li>✓ Carta digital y vitrina web</li>
                <li>✓ Identidad personalizada del local</li>
              </ul>
            </article>
            <article className="rounded-2xl border-2 border-ink bg-lime/30 p-6 shadow-[4px_4px_0_0_var(--color-ink)]">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-ink/65">Plan Full</p>
              <p className="mt-2 font-display text-4xl font-bold">
                $34.660 <span className="text-sm font-semibold">+ IVA / mes</span>
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink/70">
                Desde $34.660 + IVA / mes. Gestión integral de la operación y la vitrina digital; el
                valor final depende de las vistas y funciones que solicites.
              </p>
              <ul className="mt-5 space-y-2 text-sm font-semibold">
                <li>✓ Landing y carta personalizada con tu marca</li>
                <li>✓ Garzones ilimitados</li>
                <li>✓ Mejoras continuas del software</li>
              </ul>
            </article>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-ink/55">
            El Plan Full parte en $34.660 + IVA / mes y puede variar según las vistas y funciones
            solicitadas. Pago mediante transferencia a Mercado Pago. Se emite factura electrónica
            más IVA. La continuidad del servicio se confirma una vez revisado el pago.
          </p>
          <p className="mt-2 inline-flex rounded-full border border-ink/15 bg-card px-3 py-1.5 text-xs font-semibold text-ink/65">
            Próximamente aceptaremos pagos en línea mediante pasarelas de pago.
          </p>
        </section>
      </article>
    </MarketingPage>
  );
}
