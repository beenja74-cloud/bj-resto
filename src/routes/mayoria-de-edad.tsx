import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage } from "@/components/public/PublicSite";

export const Route = createFileRoute("/mayoria-de-edad")({
  head: () => ({
    meta: [
      { title: "Política de mayoría de edad (+18) · BJresto" },
      {
        name: "description",
        content:
          "Política de acceso y consumo para mayores de 18 años en locales asociados a BJresto.",
      },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "/mayoria-de-edad" }],
  }),
  component: AgePolicyPage,
});

function AgePolicyPage() {
  return (
    <PublicPage>
      <article className="prose prose-sm max-w-3xl text-ink/80">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/50">Transparencia</p>
        <h1>Política de mayoría de edad (+18)</h1>
        <p>
          Esta política informa las condiciones generales para visitar y participar en experiencias
          de locales que ofrecen bebidas alcohólicas o entretenimiento para adultos.
        </p>
        <h2>Acceso y consumo</h2>
        <p>
          El acceso, permanencia y consumo de bebidas alcohólicas están destinados exclusivamente a
          personas mayores de 18 años. Las personas menores de edad no deben comprar, consumir ni
          permanecer en áreas restringidas para adultos.
        </p>
        <h2>Validación en el local</h2>
        <p>
          El local puede solicitar un documento válido para verificar la edad y puede rechazar una
          venta, reserva o ingreso cuando no sea posible comprobarla. La confirmación de edad en un
          formulario no reemplaza esa verificación.
        </p>
        <h2>Responsabilidad</h2>
        <p>
          Cada visitante debe entregar información verdadera, respetar las reglas del local y no
          facilitar bebidas alcohólicas a menores. BJresto proporciona herramientas de información y
          gestión; las decisiones de admisión y atención corresponden al local respectivo.
        </p>
        <p>
          Esta información debe interpretarse junto con la normativa local aplicable y puede ser
          revisada con asesoría legal. Para consultas sobre privacidad, revisa la{" "}
          <Link to="/privacidad">Política de privacidad</Link> o escribe a{" "}
          <a href="mailto:hola@bjresto.cl">hola@bjresto.cl</a>.
        </p>
      </article>
    </PublicPage>
  );
}
