import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BarChart3,
  Check,
  CircleDollarSign,
  ClipboardList,
  Globe2,
  LayoutDashboard,
  PackageCheck,
  ReceiptText,
  Store,
  Users,
  WalletCards,
} from "lucide-react";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";
import { MarketingPage } from "@/components/public/MarketingPage";

const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/retornodeinversion")({
  head: () => ({
    meta: [
      { title: "Retorno de inversión para restaurantes | BJresto" },
      {
        name: "description",
        content:
          "Conoce cómo BJresto conecta tu landing, carta y operación interna para convertir mejor, reducir fugas y recuperar control del negocio gastronómico.",
      },
      { name: "robots", content: "index, follow" },
      { property: "og:type", content: "website" },
      {
        property: "og:title",
        content: "El retorno de inversión de ordenar tu restaurante | BJresto",
      },
      {
        property: "og:description",
        content:
          "Una landing con tu marca, carta digital y un ecosistema Pro para pedidos, caja, inventario y decisiones con contexto.",
      },
      { property: "og:url", content: "https://bjresto.com/retornodeinversion" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "El retorno de inversión de ordenar tu restaurante | BJresto",
      },
      {
        name: "twitter:description",
        content:
          "Una landing con tu marca, carta digital y un ecosistema Pro para pedidos, caja, inventario y decisiones con contexto.",
      },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
    ],
    links: [{ rel: "canonical", href: "https://bjresto.com/retornodeinversion" }],
  }),
  component: ReturnOnInvestmentPage,
});

const publicLayer = [
  {
    icon: Globe2,
    title: "Landing con tu marca",
    text: "Tu restaurante se presenta con su nombre, identidad, novedades, eventos y una experiencia propia.",
  },
  {
    icon: ClipboardList,
    title: "Carta digital siempre viva",
    text: "Productos, precios, fotos, disponibilidad y promociones sin reimprimir cada cambio.",
  },
  {
    icon: Users,
    title: "Más oportunidades de visita",
    text: "Una puerta de entrada para reservas, celebraciones, empresas, beneficios y clientes frecuentes.",
  },
];

const proLayer = [
  {
    icon: LayoutDashboard,
    title: "Una operación conectada",
    text: "Resumen, mesas, pedidos, cocina, caja, inventario, finanzas y equipo dentro del mismo contexto.",
  },
  {
    icon: ReceiptText,
    title: "Pedidos hasta el cierre",
    text: "El pedido llega al flujo correcto, se cobra, se concilia y deja señales para decidir mejor.",
  },
  {
    icon: PackageCheck,
    title: "Control que protege el margen",
    text: "Inventario, proveedores, costos, gastos, comisiones y rentabilidad para entender qué realmente queda.",
  },
];

const roiLevers = [
  "Menos ventas perdidas por cartas desactualizadas o productos sin disponibilidad.",
  "Menos tiempo buscando información entre planillas, chats y sistemas separados.",
  "Menos errores de traspaso entre salón, cocina, barra y caja.",
  "Más capacidad de repetir visitas con una marca, beneficios y comunicación propia.",
  "Más claridad para detectar fugas, costos y productos que sí sostienen el negocio.",
];

function ReturnOnInvestmentPage() {
  return (
    <MarketingPage>
      <article>
        <section
          className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]"
          aria-labelledby="roi-title"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-coral">
              Retorno de inversión
            </p>
            <h1
              id="roi-title"
              className="mt-3 max-w-3xl font-display text-5xl font-bold leading-[0.94] sm:text-7xl"
            >
              El ecosistema que se paga cuando el turno deja de escaparse.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink/70 sm:text-lg">
              BJresto no es sólo una carta ni otro dashboard. Es la capa pública que atrae y la capa
              operativa que ordena, para que cada visita, pedido y cierre tenga continuidad.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/demo"
                className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-ink px-5 py-3 text-sm font-bold text-canvas shadow-[4px_4px_0_0_var(--color-coral)] transition-transform hover:-translate-y-0.5"
              >
                Evaluar mi negocio <ArrowRight className="size-4" />
              </Link>
              <Link
                to="/presentacion"
                className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-card px-5 py-3 text-sm font-bold transition-transform hover:-translate-y-0.5"
              >
                Ver la presentación
              </Link>
            </div>
          </div>
          <div className="rounded-2xl border-2 border-ink bg-ink p-5 text-canvas shadow-[6px_6px_0_0_var(--color-coral)] sm:p-7">
            <CircleDollarSign className="size-8 text-butter" aria-hidden />
            <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.2em] text-canvas/55">
              La pregunta correcta
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold leading-tight">
              ¿Cuánto te cuesta hoy no tener el contexto?
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-canvas/70">
              El retorno no viene de acumular funciones. Viene de reducir fricción en los momentos
              que se repiten todos los días: atraer, tomar, producir, cobrar y revisar.
            </p>
          </div>
        </section>

        <section className="mt-20" aria-labelledby="layers-title">
          <div className="max-w-2xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-coral">
              Dos capas, una misma marca
            </p>
            <h2
              id="layers-title"
              className="mt-2 font-display text-4xl font-bold leading-tight sm:text-5xl"
            >
              Empieza visible. Crece conectado.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-ink/70">
              Puedes partir con una presencia digital profesional y sumar la operación integral
              cuando el negocio necesite más velocidad, control y trazabilidad.
            </p>
          </div>
          <div className="mt-8 grid gap-5 lg:grid-cols-2">
            <LayerCard
              title="Landing + Carta"
              eyebrow="La puerta de entrada"
              tone="bg-butter/30"
              items={publicLayer}
            />
            <LayerCard
              title="Plan Pro"
              eyebrow="El ecosistema interno"
              tone="bg-lime/25"
              items={proLayer}
            />
          </div>
        </section>

        <section
          className="mt-20 grid gap-8 lg:grid-cols-[0.8fr_1.2fr]"
          aria-labelledby="levers-title"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-coral">
              Dónde aparece el retorno
            </p>
            <h2
              id="levers-title"
              className="mt-2 font-display text-4xl font-bold leading-tight sm:text-5xl"
            >
              Cada fuga que dejas de repetir libera margen.
            </h2>
          </div>
          <div className="space-y-3">
            {roiLevers.map((lever) => (
              <div
                key={lever}
                className="flex items-start gap-3 rounded-xl border-2 border-ink/15 bg-card p-4"
              >
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border-2 border-ink bg-lime">
                  <Check className="size-3" aria-hidden />
                </span>
                <p className="text-sm font-semibold leading-relaxed">{lever}</p>
              </div>
            ))}
          </div>
        </section>

        <section
          className="mt-20 rounded-2xl border-2 border-ink bg-canvas p-5 shadow-[5px_5px_0_0_var(--color-ink)] sm:p-8"
          aria-labelledby="flow-title"
        >
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-coral">
                El turno completo
              </p>
              <h2 id="flow-title" className="mt-2 font-display text-3xl font-bold sm:text-4xl">
                De la primera visita a la decisión del encargado.
              </h2>
            </div>
            <BarChart3 className="size-10 text-coral" aria-hidden />
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [Store, "Atraer", "Landing, carta, eventos y beneficios"],
              [ClipboardList, "Ordenar", "Mesas, pedidos y comandas"],
              [WalletCards, "Cobrar", "Pagos, propinas y cuadre de caja"],
              [BarChart3, "Decidir", "Inventario, costos y rentabilidad"],
            ].map(([Icon, title, text]) => {
              const StepIcon = Icon as typeof Store;
              return (
                <div key={title as string} className="rounded-xl border-2 border-ink bg-card p-4">
                  <StepIcon className="size-5 text-coral" aria-hidden />
                  <h3 className="mt-4 font-display text-lg font-bold">{title as string}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink/65">{text as string}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-20 max-w-3xl" aria-labelledby="next-title">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-coral">
            Siguiente paso
          </p>
          <h2
            id="next-title"
            className="mt-2 font-display text-4xl font-bold leading-tight sm:text-5xl"
          >
            Mide el impacto en tu propio turno.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-ink/70">
            Solicita una demo de 7 días con configuración inicial. La conversación parte desde tu
            flujo real: cómo atraes, cómo vendes, cómo cobras y dónde hoy se pierde información.
          </p>
          <Link
            to="/demo"
            className="mt-6 inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-coral px-5 py-3 text-sm font-bold shadow-[4px_4px_0_0_var(--color-ink)] transition-transform hover:-translate-y-0.5"
          >
            Quiero revisar mi retorno <ArrowRight className="size-4" />
          </Link>
        </section>
      </article>
    </MarketingPage>
  );
}

function LayerCard({
  title,
  eyebrow,
  tone,
  items,
}: {
  title: string;
  eyebrow: string;
  tone: string;
  items: Array<{ icon: typeof Globe2; title: string; text: string }>;
}) {
  return (
    <div className={`rounded-2xl border-2 border-ink p-5 sm:p-6 ${tone}`}>
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-ink/55">{eyebrow}</p>
      <h3 className="mt-2 font-display text-3xl font-bold">{title}</h3>
      {title === "Plan Pro" ? (
        <p className="mt-2 text-sm font-bold text-ink/70">
          Desde $34.660 + IVA / mes · valor final según vistas y funciones solicitadas.
        </p>
      ) : null}
      <div className="mt-6 space-y-4">
        {items.map(({ icon: Icon, title: itemTitle, text }) => (
          <div key={itemTitle} className="flex gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border-2 border-ink bg-card">
              <Icon className="size-4 text-coral" aria-hidden />
            </span>
            <div>
              <h4 className="font-display text-base font-bold">{itemTitle}</h4>
              <p className="mt-1 text-sm leading-relaxed text-ink/65">{text}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
