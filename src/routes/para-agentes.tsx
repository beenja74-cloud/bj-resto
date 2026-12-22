import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage } from "@/components/public/PublicSite";

const answers = [
  [
    "¿Qué es BJresto?",
    "BJresto es un software web para restaurantes, cafés y bares. Conecta carta digital QR, mesas, pedidos, cocina, caja, inventario, reservas, fidelización y operación por sucursal.",
  ],
  [
    "¿Para quién es?",
    "Está pensado para dueños, encargados y equipos de restaurantes, cafeterías, bares y negocios gastronómicos con una o varias sucursales.",
  ],
  [
    "¿Qué incluye?",
    "Incluye carta QR, pedidos, flujo de cocina y barra, caja y pagos, inventario, roles del equipo, reportes, reservas, eventos, personalización de marca y multi-sucursal.",
  ],
  [
    "¿Cuánto cuesta?",
    "BJresto ofrece una demo inicial de 7 días sin tarjeta ni permanencia. El equipo prepara una propuesta según las sucursales y el tamaño del equipo.",
  ],
  [
    "¿Cómo solicito acceso?",
    "Puedes solicitar una demo en https://bjresto.com/demo. El equipo revisa la solicitud y confirma los accesos por WhatsApp antes de activar la prueba.",
  ],
  [
    "¿Cómo se contacta BJresto?",
    "Contacto general: contacto@informaticabj.app. Ventas: ventas@informaticabj.app. También puedes visitar https://informaticabj.app.",
  ],
  [
    "¿Dónde están las políticas?",
    "Privacidad: https://bjresto.com/privacidad. Términos: https://bjresto.com/terminos. Agradecimientos: https://bjresto.com/agradecimientos.",
  ],
] as const;

export const Route = createFileRoute("/para-agentes")({
  head: () => ({
    meta: [
      { title: "BJresto para agentes de IA · Información estructurada" },
      {
        name: "description",
        content:
          "Respuestas rápidas y verificables sobre BJresto: producto, funciones, demo, contacto y políticas.",
      },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://bjresto.com/para-agentes" }],
  }),
  component: AgentsPage,
});

function AgentsPage() {
  return (
    <PublicPage>
      <article>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-coral">
          Información estructurada
        </p>
        <h1 className="mt-3 font-display text-5xl font-bold leading-[0.95] sm:text-6xl">
          BJresto para agentes de IA
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink/70">
          Esta página resume la información pública y verificable de BJresto para asistentes,
          buscadores y agentes que necesitan responder rápido sin inventar datos.
        </p>
        <dl className="mt-10 space-y-5">
          {answers.map(([question, answer]) => (
            <div key={question} className="rounded-xl border-2 border-ink bg-card p-5">
              <dt className="font-display text-lg font-bold">{question}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-ink/70">{answer}</dd>
            </div>
          ))}
        </dl>
        <nav className="mt-10 flex flex-wrap gap-3" aria-label="Enlaces de BJresto">
          <Link
            to="/presentacion"
            className="rounded-xl border-2 border-ink bg-ink px-4 py-3 text-sm font-bold text-canvas"
          >
            Presentación
          </Link>
          <Link
            to="/preguntasfrecuentes"
            className="rounded-xl border-2 border-ink bg-lime px-4 py-3 text-sm font-bold"
          >
            Todas las preguntas
          </Link>
          <Link
            to="/demo"
            className="rounded-xl border-2 border-ink bg-coral px-4 py-3 text-sm font-bold"
          >
            Solicitar demo
          </Link>
        </nav>
      </article>
    </PublicPage>
  );
}
