import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2, ShieldCheck, Utensils } from "lucide-react";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";
import { PublicPage } from "@/components/public/PublicSite";

const pageTitle = "Quiénes somos · BJ Servicios Informáticos SpA";
const pageDescription = "Conoce a BJ Servicios Informáticos SpA y el propósito de BJresto.";
const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/acerca-de")({
  head: () => ({
    meta: [
      { title: pageTitle },
      { name: "description", content: pageDescription },
      { property: "og:type", content: "website" },
      { property: "og:title", content: pageTitle },
      { property: "og:description", content: pageDescription },
      { property: "og:url", content: "https://bjresto.com/acerca-de" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: pageTitle },
      { name: "twitter:description", content: pageDescription },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "/acerca-de" }],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <PublicPage>
      <div className="space-y-8">
        <header className="max-w-3xl space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/50">
            La empresa detrás del producto
          </p>
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
            Quiénes somos
          </h1>
          <p className="text-base leading-relaxed text-ink/65">
            BJ Servicios Informáticos SpA crea herramientas digitales para que restaurantes, cafés y
            bares trabajen con menos fricción y más información útil.
          </p>
        </header>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              Icon: Building2,
              title: "BJ Servicios Informáticos SpA",
              text: "Titular, desarrolladora y distribuidora legal de BJresto.",
            },
            {
              Icon: Utensils,
              title: "Operación real",
              text: "Diseñamos alrededor de mesas, cocina, caja, inventario y clientes.",
            },
            {
              Icon: ShieldCheck,
              title: "Responsabilidad",
              text: "Priorizamos privacidad, aislamiento por sucursal y controles verificables.",
            },
          ].map(({ Icon, title, text }) => (
            <div key={title} className="rounded-2xl border-2 border-ink bg-card p-4">
              <Icon className="size-5" aria-hidden />
              <h2 className="mt-3 font-display font-bold">{title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-ink/60">{text}</p>
            </div>
          ))}
        </div>
        <article className="prose prose-sm max-w-3xl text-ink/80">
          <h2>Qué es BJresto</h2>
          <p>
            BJresto es una plataforma web para publicar una carta digital y ordenar parte de la
            operación de un local. Conecta la experiencia pública con mesas, pedidos, cocina, caja,
            inventario, finanzas, agenda y fidelización según la configuración del restaurante.
          </p>
          <h2>Cómo trabajamos</h2>
          <p>
            Buscamos que cada pantalla responda a una tarea concreta. El restaurante mantiene el
            control de sus precios, horarios, contenidos, accesos y datos. El equipo de BJ Servicios
            Informáticos SpA mantiene el producto, la infraestructura y las medidas técnicas del
            servicio contratado.
          </p>
          <h2>Alcance y límites</h2>
          <p>
            BJresto es una herramienta de apoyo. No reemplaza las obligaciones legales, tributarias,
            sanitarias, laborales, contables ni de protección al consumidor del restaurante. Cada
            local debe revisar la información que publica y las decisiones que toma con ella.
          </p>
          <p>
            Conoce nuestra <Link to="/privacidad">política de privacidad y cookies</Link>, los{" "}
            <Link to="/terminos">términos de uso</Link> o{" "}
            <Link to="/contacto">contacta al equipo</Link>.
          </p>
        </article>
      </div>
    </PublicPage>
  );
}
