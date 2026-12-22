import { createFileRoute } from "@tanstack/react-router";
import { HeartHandshake, Landmark, Scale, Sparkles } from "lucide-react";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";
import { PublicPage } from "@/components/public/PublicSite";

const pageTitle = "Agradecimientos y financiamiento · BJresto";
const pageDescription =
  "Agradecimientos, dependencias y transparencia de financiamiento de BJresto.";
const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/agradecimientos")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: pageTitle },
      {
        name: "description",
        content: pageDescription,
      },
      { property: "og:title", content: pageTitle },
      {
        property: "og:description",
        content: pageDescription,
      },
      { property: "og:url", content: "https://bjresto.com/agradecimientos" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:title", content: pageTitle },
      { name: "twitter:description", content: pageDescription },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "/agradecimientos" }],
  }),
  component: ThanksPage,
});

function ThanksPage() {
  return (
    <PublicPage>
      <div className="space-y-8">
        <header className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/50">
            Transparencia del proyecto
          </p>
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
            Gracias por construir con nosotros.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-ink/65">
            BJresto existe gracias a restaurantes que comparten sus problemas reales, equipos que
            prueban cada flujo y herramientas abiertas que hacen posible entregar una experiencia
            rápida.
          </p>
        </header>
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="rounded-2xl border-2 border-ink bg-butter/60 p-5">
            <HeartHandshake className="size-6" aria-hidden />
            <h2 className="mt-3 font-display text-xl font-bold">A nuestros primeros locales</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              Gracias por compartir horarios, comandas, cierres de caja y esas pequeñas fricciones
              que sólo aparecen en un turno lleno.
            </p>
          </section>
          <section className="rounded-2xl border-2 border-ink bg-card p-5">
            <Sparkles className="size-6" aria-hidden />
            <h2 className="mt-3 font-display text-xl font-bold">A la comunidad técnica</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              Usamos y respetamos proyectos de código abierto, tipografías, iconos y servicios que
              permiten que la plataforma sea mantenible.
            </p>
          </section>
          <section className="rounded-2xl border-2 border-ink bg-card p-5">
            <Landmark className="size-6" aria-hidden />
            <h2 className="mt-3 font-display text-xl font-bold">Financiamiento</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              El producto se sostiene con el trabajo del equipo y los planes de servicio contratados
              por los restaurantes. No declaramos subvenciones, inversión pública ni patrocinadores
              no publicados.
            </p>
          </section>
          <section className="rounded-2xl border-2 border-ink bg-card p-5">
            <Scale className="size-6" aria-hidden />
            <h2 className="mt-3 font-display text-xl font-bold">Créditos y avisos</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              Si una imagen, librería o crédito debe corregirse, escríbenos. Preferimos reconocer y
              resolver rápido antes que ocultar una atribución.
            </p>
          </section>
        </div>
        <section className="rounded-2xl border-2 border-ink bg-coral/15 p-5 text-sm leading-relaxed text-ink/75">
          <h2 className="font-display text-lg font-bold">Titularidad y uso responsable</h2>
          <p className="mt-2">
            <strong>BJ Servicios Informáticos SpA</strong> es la titular, desarrolladora y
            distribuidora legal de BJresto. La aplicación es una herramienta de apoyo: cada
            restaurante responde por sus datos, configuraciones, accesos, obligaciones y decisiones.
            No somos responsables del mal uso de la app ni de operaciones realizadas fuera de las
            instrucciones, permisos y controles del cliente, en la medida permitida por la ley.
            Revisa los{" "}
            <a href="/terminos" className="font-semibold underline">
              Términos y condiciones
            </a>{" "}
            para conocer el alcance completo.
          </p>
        </section>
        <p className="text-sm text-ink/65">
          ¿Quieres colaborar, probar el producto o aportar experiencia de restaurante?{" "}
          <a href="/trabaja-con-nosotros" className="font-semibold underline">
            Conversemos aquí.
          </a>
        </p>
      </div>
    </PublicPage>
  );
}
