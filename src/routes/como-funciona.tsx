import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";
import { MarketingPage } from "@/components/public/MarketingPage";
import { SlideHeading } from "./presentacion";

const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;
const steps = [
  ["Garzón", "Toma el pedido en la mesa y lo envía con contexto."],
  ["Cocina", "Recibe la comanda correcta y actualiza el estado."],
  ["Caja", "Concilia pagos, propinas y cierre sin cruces."],
  ["Encargado", "Monitorea el turno y coordina el local en vivo."],
] as const;

export const Route = createFileRoute("/como-funciona")({
  head: () => ({
    meta: [
      { title: "Cómo funciona un software para restaurantes | BJresto" },
      {
        name: "description",
        content:
          "Conoce cómo BJresto conecta carta QR, pedidos, cocina, caja e inventario durante un turno real.",
      },
      {
        name: "keywords",
        content:
          "cómo funciona software restaurante, flujo pedidos cocina caja, sistema gastronómico",
      },
      { name: "robots", content: "index, follow" },
      { property: "og:title", content: "Cómo funciona BJresto durante un turno" },
      {
        property: "og:description",
        content:
          "Del primer toque al cierre: cada rol trabaja sobre el mismo contexto de sucursal.",
      },
      { property: "og:url", content: "https://bjresto.com/como-funciona" },
      { property: "og:image", content: socialImage },
    ],
    links: [{ rel: "canonical", href: "https://bjresto.com/como-funciona" }],
  }),
  component: HowItWorksPage,
});

function HowItWorksPage() {
  return (
    <MarketingPage>
      <article>
        <header className="max-w-3xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-coral">
            Flujo E2E · una misma sucursal
          </p>
          <h1 className="mt-3 font-display text-5xl font-bold leading-[0.95] sm:text-7xl">
            Del primer toque al cierre, todos ven lo que necesitan.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink/70 sm:text-lg">
            BJresto conecta cada paso del turno para que la carta atraiga, el pedido se ordene,
            cocina produzca, caja concilie y el encargado decida.
          </p>
        </header>
        <figure className="mt-8 overflow-hidden rounded-2xl border-2 border-ink">
          <img
            src="/marketing/como-funciona-turno.webp"
            alt="Garzona y chef coordinan un pedido durante el servicio"
            loading="lazy"
            decoding="async"
            width={1800}
            height={1012}
            className="aspect-[16/9] w-full object-cover"
          />
        </figure>
        <section className="mt-12" aria-labelledby="flujo-title">
          <SlideHeading
            eyebrow="Una operación coordinada"
            title="El contexto acompaña al pedido."
            text="No necesitas copiar información entre aplicaciones: cada rol recibe sólo lo que necesita para avanzar."
          />
          <div className="mt-8 grid gap-3 md:grid-cols-4">
            {steps.map(([role, text], index) => (
              <article
                key={role}
                className="rounded-xl border-2 border-ink bg-card p-4 shadow-[3px_3px_0_0_var(--color-ink)]"
              >
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-coral">
                  Paso 0{index + 1}
                </span>
                <h2 className="mt-4 font-display text-xl font-bold">{role}</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink/65">{text}</p>
                <Check className="mt-6 size-5 text-lime" aria-hidden />
              </article>
            ))}
          </div>
        </section>
        <Link
          to="/demo"
          className="mt-10 inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-ink px-5 py-3 text-sm font-bold text-canvas shadow-[4px_4px_0_0_var(--color-coral)]"
        >
          Solicitar una demo <ArrowRight className="size-4" />
        </Link>
      </article>
    </MarketingPage>
  );
}
