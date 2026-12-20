import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage } from "@/components/public/PublicSite";

export const Route = createFileRoute("/acerca-de")({
  head: () => ({
    meta: [
      { title: "Acerca de BJresto" },
      {
        name: "description",
        content: "Conoce BJresto, una plataforma y herramienta para restaurantes y sus clientes.",
      },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "/acerca-de" }],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <PublicPage>
      <article className="prose prose-sm max-w-3xl text-ink/80">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/50">BJresto</p>
        <h1>Acerca de BJresto</h1>
        <p>
          BJresto es una plataforma y herramienta digital para que restaurantes puedan presentar su
          propuesta, publicar cartas, recibir solicitudes y ordenar parte de su operación online.
        </p>
        <h2>Para restaurantes y sus clientes</h2>
        <p>
          Ayudamos a los locales a ofrecer información clara y experiencias digitales más simples,
          mientras sus clientes pueden consultar una carta, conocer el lugar y usar los canales de
          contacto habilitados por cada restaurante.
        </p>
        <h2>Información responsable</h2>
        <p>
          Cada local define sus horarios, disponibilidad, precios, reglas de acceso y
          confirmaciones. Los pedidos públicos que se envían por WhatsApp deben ser confirmados por
          el cliente y atendidos por el local.
        </p>
        <p>
          Conoce también nuestra <Link to="/privacidad">Política de privacidad</Link>, los{" "}
          <Link to="/terminos">Términos y condiciones</Link> y las oportunidades para{" "}
          <Link to="/trabaja-con-nosotros">trabajar con nosotros</Link>. Para contactarnos, escribe
          a <a href="mailto:hola@bjresto.cl">hola@bjresto.cl</a>.
        </p>
      </article>
    </PublicPage>
  );
}
