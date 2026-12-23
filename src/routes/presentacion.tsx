import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Check,
  ChefHat,
  ClipboardList,
  Gauge,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  MonitorSmartphone,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Store,
  Users,
  Utensils,
  X,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  BJRESTO_SAAS_ISOTIPO_ON_DARK_URL,
  BJRESTO_SAAS_ISOTIPO_SIZE,
  BJRESTO_SAAS_ISOTIPO_URL,
  BJRESTO_SAAS_WORDMARK_URL,
  LEGACY_CORPORATE_LOGO_URL,
} from "@/components/brand-assets";
import { EntryAccessLink } from "@/components/pos/EntryAccessLink";
import { Button } from "@/components/ui/button";
import { PublicFooter } from "@/components/public/PublicFooter";
import restaurantPhoto from "@/assets/restaurante-turno.webp.asset.json";
import menuPhoto from "@/assets/carta-platos.webp.asset.json";
import kitchenPhoto from "@/assets/equipo-cocina.webp.asset.json";
import {
  differentiatorCards,
  differentiators,
  faqItems,
  featureCards,
} from "@/components/public/marketing-content";

const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;
const cartaRealPhoto = "/marketing/carta-real-demo.webp";
const presentationHeroPhoto = "/marketing/presentacion-hero.webp";
const presentationFlowPhoto = "/marketing/presentacion-flujo-cocina.webp";
const presentationBrandPhoto = "/marketing/presentacion-marca.webp";
const presentationDifferencePhoto = "/marketing/presentacion-diferencia.webp";
const presentationCtaPhoto = "/marketing/presentacion-cta.webp";
const presentationFaqPhoto = "/marketing/presentacion-faq.webp";
const presentationBrandDetailPhoto = "/marketing/presentacion-marca-detalle.webp";
const presentationClosingPhoto = "/marketing/presentacion-cierre.webp";
const presentationDemoPhoto = "/marketing/presentacion-demo.webp";

export const Route = createFileRoute("/presentacion")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Software para restaurantes, cafés y bares | BJresto" },
      {
        name: "description",
        content:
          "Sistema de gestión para restaurantes, cafés y bares: conecta carta QR, pedidos, cocina, caja e inventario. Solicita una demo de BJresto.",
      },
      { name: "robots", content: "index, follow" },
      {
        name: "keywords",
        content:
          "software para restaurantes, sistema de gestión para restaurantes, POS para restaurantes, carta QR, software para cafés y bares",
      },
      { property: "og:title", content: "Software para restaurantes, cafés y bares | BJresto" },
      {
        property: "og:description",
        content:
          "Sistema de gestión para restaurantes, cafés y bares: conecta carta QR, pedidos, cocina, caja e inventario. Solicita una demo de BJresto.",
      },
      { property: "og:url", content: "https://bjresto.com/" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:title", content: "Software para restaurantes, cafés y bares | BJresto" },
      {
        name: "twitter:description",
        content:
          "Sistema de gestión para restaurantes, cafés y bares: conecta carta QR, pedidos, cocina, caja e inventario. Solicita una demo de BJresto.",
      },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
    ],
    links: [{ rel: "canonical", href: "https://bjresto.com/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "BJresto",
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web",
          description:
            "Software de gestión para restaurantes, cafés y bares con carta QR, landing tipo blog, agenda de eventos, reservas corporativas y para celebraciones, tarjeta de beneficios, mesas, pedidos, cocina, caja, inventario y finanzas.",
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "CLP",
            description: "Demo inicial de 7 días",
          },
          audience: {
            "@type": "BusinessAudience",
            audienceType: "Dueños y encargados de restaurantes, cafés y bares",
          },
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: "¿Qué es BJresto?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "BJresto es un sistema para restaurantes, cafés y bares que conecta carta QR y una landing tipo blog por sucursal con eventos, reservas, mesas, pedidos, cocina, caja, inventario y finanzas.",
              },
            },
            {
              "@type": "Question",
              name: "¿Puedo recibir reservas de empresas, cumpleaños y eventos?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Sí. La landing pública permite publicar eventos y recibir solicitudes de reserva para reuniones de empresa, cumpleaños, celebraciones, cenas grupales y otras experiencias del restaurante.",
              },
            },
            {
              "@type": "Question",
              name: "¿BJresto incluye beneficios y fidelización de clientes?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Sí. Puedes comunicar premios, descuentos y una tarjeta de beneficios para reconocer a tus clientes frecuentes y apoyar campañas de fidelización desde la experiencia de tu marca.",
              },
            },
            {
              "@type": "Question",
              name: "¿Cómo funciona BJresto?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "El cliente consulta la carta, el equipo toma y envía pedidos, cocina recibe comandas, caja concilia pagos y el encargado revisa la operación desde un mismo sistema.",
              },
            },
            {
              "@type": "Question",
              name: "¿Qué vistas incluye BJresto?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Incluye resumen, mesas, carta, cocina, caja, inventario, finanzas, equipo, premios, registros y carta pública personalizada por sucursal.",
              },
            },
          ],
        }),
      },
    ],
  }),
  component: PresentacionPage,
});

const roleSteps: Array<{ icon: LucideIcon; role: string; action: string; tone: string }> = [
  {
    icon: Users,
    role: "Garzón",
    action: "Toma el pedido en la mesa y lo envía con contexto",
    tone: "bg-lime/20",
  },
  {
    icon: ChefHat,
    role: "Cocina",
    action: "Recibe la comanda correcta y actualiza el estado",
    tone: "bg-coral/18",
  },
  {
    icon: ReceiptText,
    role: "Caja",
    action: "Concilia pagos, propinas y cierre sin cruces",
    tone: "bg-butter/30",
  },
  {
    icon: BarChart3,
    role: "Encargado",
    action: "Monitorea el turno y coordina el local en vivo",
    tone: "bg-sky/20",
  },
];

export function ProductFaq() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  return (
    <div className="grid gap-6 lg:grid-cols-[0.72fr_1.28fr] lg:items-start">
      <div>
        <SlideHeading
          eyebrow="Preguntas que importan"
          title="Todo lo que tu negocio necesita, explicado sin letra chica."
          text="Si eres dueño o encargado de un restaurante, café o bar, aquí tienes el mapa completo: qué es, cómo funciona y qué puede ver cada persona del equipo."
        />
        <div className="mt-5 grid grid-cols-2 gap-2 text-[10px] font-bold sm:grid-cols-4 lg:grid-cols-2">
          {[
            "Carta QR",
            "Mesas y pedidos",
            "Cocina y barra",
            "Caja y finanzas",
            "Inventario",
            "Multi-sucursal",
            "Reservas y eventos",
            "Beneficios y premios",
          ].map((item) => (
            <div key={item} className="rounded-lg border-2 border-ink bg-lime/25 px-2.5 py-2">
              {item}
            </div>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <img
            src={presentationFaqPhoto}
            alt="Atención cercana en el salón de un restaurante"
            loading="lazy"
            decoding="async"
            width={1792}
            height={1008}
            className="aspect-[4/3] w-full rounded-lg object-cover object-right"
          />
          <img
            src={presentationCtaPhoto}
            alt="Carta digital para consultar productos del restaurante"
            loading="lazy"
            decoding="async"
            width={893}
            height={768}
            className="aspect-[4/3] w-full rounded-lg object-cover"
          />
        </div>
      </div>
      <div className="space-y-2" aria-label="Preguntas frecuentes sobre BJresto">
        {faqItems.map((item, index) => (
          <details
            key={item.question}
            open={openFaq === index}
            className="faq-accordion group rounded-xl border-2 border-ink bg-card p-3.5 open:bg-butter/25"
          >
            <summary
              onClick={(event) => {
                event.preventDefault();
                setOpenFaq((current) => (current === index ? null : index));
              }}
              className="flex cursor-pointer list-none items-start justify-between gap-3 font-display text-sm font-bold leading-tight [&::-webkit-details-marker]:hidden"
            >
              <span>
                <span className="mr-2 text-coral">{String(index + 1).padStart(2, "0")}</span>
                {item.question}
              </span>
              <span className="grid size-6 shrink-0 place-items-center rounded-md border-2 border-ink text-base leading-none transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-2 max-w-2xl pr-8 text-xs leading-relaxed text-ink/70">{item.answer}</p>
          </details>
        ))}
      </div>
    </div>
  );
}

function RoiTeaser() {
  return (
    <div className="mb-8 grid gap-4 rounded-2xl border-2 border-ink bg-butter/30 p-5 shadow-[4px_4px_0_0_var(--color-ink)] sm:grid-cols-[1.2fr_0.8fr] sm:items-center sm:p-6">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-coral">
          El negocio detrás del software
        </p>
        <h2 className="mt-2 font-display text-2xl font-bold leading-tight sm:text-3xl">
          No pagas por más pantallas. Inviertes en menos fugas.
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink/70">
          Descubre cómo una landing con tu marca, una carta siempre actualizada y la operación Pro
          pueden convertir más visitas en ventas y más ventas en control.
        </p>
      </div>
      <div className="sm:justify-self-end">
        <Link
          to="/retornodeinversion"
          className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-ink px-4 py-3 text-sm font-bold text-canvas shadow-[3px_3px_0_0_var(--color-coral)] transition-transform hover:-translate-y-0.5"
        >
          Ver el retorno de inversión <ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}

function WindowChrome({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="flex h-[500px] flex-col overflow-hidden rounded-2xl border-2 border-ink/80 bg-card shadow-[4px_4px_0_0_rgba(0,0,0,0.12)] sm:h-[430px] lg:h-[400px]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-ink bg-canvas px-3.5 py-2 text-[9px] font-bold uppercase tracking-[0.16em] text-ink/55">
        <span className="flex items-center gap-2">
          <span className="flex gap-1">
            <i className="size-1.5 rounded-full bg-coral" />
            <i className="size-1.5 rounded-full bg-butter" />
            <i className="size-1.5 rounded-full bg-lime" />
          </span>
          {label}
        </span>
        <span className="hidden sm:inline">BJresto / demo en vivo</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </div>
  );
}

/** Anima un número hacia `target` con easing; sube solo de forma incremental. */
function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    const from = prev.current;
    prev.current = target;
    if (from === target) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(from + (target - from) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

const clp = (n: number) => `$${n.toLocaleString("es-CL")}`;

/** Tarjeta de métrica con número que cuenta solo y brillo que sigue el cursor. */
function StatCard({ value, label, money }: { value: number; label: string; money?: boolean }) {
  const shown = useCountUp(value);
  const ref = useRef<HTMLDivElement>(null);
  const [glow, setGlow] = useState({ x: 50, y: 50, on: false });
  return (
    <div
      ref={ref}
      onPointerMove={(e) => {
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        setGlow({
          x: ((e.clientX - r.left) / r.width) * 100,
          y: ((e.clientY - r.top) / r.height) * 100,
          on: true,
        });
      }}
      onPointerLeave={() => setGlow((g) => ({ ...g, on: false }))}
      className="relative overflow-hidden rounded-lg border-2 border-ink/15 bg-canvas p-2 transition-transform duration-200 hover:-translate-y-0.5 hover:border-ink/40"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: glow.on ? 1 : 0,
          background: `radial-gradient(90px circle at ${glow.x}% ${glow.y}%, color-mix(in oklab, var(--color-lime) 45%, transparent), transparent 70%)`,
        }}
      />
      <strong
        className={`relative block truncate whitespace-nowrap font-display leading-none tabular-nums ${money ? "text-xs sm:text-sm" : "text-sm sm:text-base"}`}
      >
        {money ? clp(shown) : shown}
      </strong>
      <span className="relative mt-1 block truncate text-[9px] font-semibold text-ink/50">
        {label}
      </span>
    </div>
  );
}

type EstadoMesa = "Libre" | "Ocupada" | "Por pagar";
const mesaTone: Record<EstadoMesa, string> = {
  Libre: "bg-card",
  Ocupada: "bg-coral/75",
  "Por pagar": "bg-butter",
};

const COMANDA_ESTADOS = ["Cola", "Preparación", "Listo"] as const;
type EstadoComanda = (typeof COMANDA_ESTADOS)[number];
const comandaTone: Record<EstadoComanda, string> = {
  Cola: "bg-canvas",
  Preparación: "bg-butter/70",
  Listo: "bg-lime",
};

type Comanda = {
  id: number;
  mesa: string;
  items: [string, number][];
  estado: EstadoComanda;
  min: number;
};
type TicketCaja = { id: number; mesa: string; total: number; metodo: string; propina: number };
type ItemInv = { nombre: string; unidad: string; nivel: number; minimo: number };

export function OperationsScreen() {
  const TABS = [
    {
      label: "Resumen",
      icon: LayoutDashboard,
      win: "Resumen del turno",
      head: "El salón, en una mirada.",
    },
    { label: "Mesas", icon: Utensils, win: "Mapa de mesas", head: "Cada mesa, en tiempo real." },
    { label: "Cocina", icon: ChefHat, win: "Comandas de cocina", head: "Comandas que fluyen." },
    { label: "Caja", icon: ReceiptText, win: "Caja y pagos", head: "Pagos claros, cierre limpio." },
    { label: "Inventario", icon: Boxes, win: "Inventario", head: "Stock bajo control." },
  ];

  const [tab, setTab] = useState(0);
  const [stats, setStats] = useState({ mesas: 18, pedidos: 42, ventas: 1240800, porPagar: 3 });
  const [attention, setAttention] = useState(6);
  const [clock, setClock] = useState("13:42");
  const [mesas, setMesas] = useState<[string, EstadoMesa][]>([
    ["Mesa 01", "Ocupada"],
    ["Mesa 04", "Ocupada"],
    ["Mesa 07", "Por pagar"],
    ["Mesa 09", "Libre"],
    ["Mesa 11", "Libre"],
    ["Terraza 02", "Ocupada"],
    ["Barra 03", "Ocupada"],
    ["Terraza 05", "Por pagar"],
  ]);
  const [comandas, setComandas] = useState<Comanda[]>([
    {
      id: 21,
      mesa: "Mesa 04",
      items: [
        ["Bao de cerdo", 2],
        ["Ramen miso", 1],
      ],
      estado: "Preparación",
      min: 6,
    },
    { id: 22, mesa: "Barra 03", items: [["Mojito", 3]], estado: "Cola", min: 2 },
    {
      id: 23,
      mesa: "Terraza 02",
      items: [
        ["Ceviche", 1],
        ["Chorrillana", 1],
        ["IPA", 2],
      ],
      estado: "Listo",
      min: 11,
    },
  ]);
  const [caja, setCaja] = useState({
    cobrado: 486900,
    propinas: 18400,
    tickets: [
      { id: 104, mesa: "Mesa 07", total: 42300, metodo: "Tarjeta", propina: 4200 },
      { id: 105, mesa: "Terraza 05", total: 28900, metodo: "Efectivo", propina: 2000 },
      { id: 106, mesa: "Mesa 12", total: 51600, metodo: "Mixto", propina: 5100 },
    ] as TicketCaja[],
  });
  const [inv, setInv] = useState<ItemInv[]>([
    { nombre: "Cervecera IPA", unidad: "latas", nivel: 72, minimo: 40 },
    { nombre: "Panco", unidad: "kg", nivel: 24, minimo: 30 },
    { nombre: "Noodles ramen", unidad: "paq.", nivel: 58, minimo: 40 },
    { nombre: "Limones", unidad: "kg", nivel: 88, minimo: 50 },
  ]);

  // Vida simulada: cada pocos segundos entra un pedido y todo avanza.
  useEffect(() => {
    const id = setInterval(() => {
      setStats((s) => ({
        mesas: Math.min(22, s.mesas + (Math.random() > 0.6 ? 1 : 0)),
        pedidos: s.pedidos + 1,
        ventas: s.ventas + 8500 + Math.floor(Math.random() * 14000),
        porPagar: Math.max(1, s.porPagar + (Math.random() > 0.5 ? 1 : -1)),
      }));
      setAttention((a) => (a >= 9 ? 3 : a + 1));

      setMesas((ms) => {
        const next = ms.map((m) => [...m] as [string, EstadoMesa]);
        const i = Math.floor(Math.random() * next.length);
        const estados: EstadoMesa[] = ["Libre", "Ocupada", "Por pagar"];
        const row = next[i];
        if (row) row[1] = estados[Math.floor(Math.random() * estados.length)] ?? "Libre";
        return next;
      });

      setComandas((cs) => {
        const idx = cs.findIndex((c) => c.estado !== "Listo");
        if (idx === -1) {
          const items = (
            [
              ["Bao de cerdo", 2],
              ["Mojito", 2],
              ["Chorrillana", 1],
              ["Ramen miso", 1],
            ] as [string, number][]
          )
            .filter(() => Math.random() > 0.45)
            .slice(0, 3);
          const nuevo: Comanda = {
            id: cs.length ? Math.max(...cs.map((c) => c.id)) + 1 : 21,
            mesa: `Mesa ${String(1 + Math.floor(Math.random() * 12)).padStart(2, "0")}`,
            items: items.length ? items : [["Bao de cerdo", 1]],
            estado: "Cola",
            min: 0,
          };
          return [...cs.slice(-3), nuevo];
        }
        return cs.map((c, i) =>
          i === idx
            ? { ...c, estado: COMANDA_ESTADOS[COMANDA_ESTADOS.indexOf(c.estado) + 1] ?? "Listo" }
            : { ...c, min: c.min + 1 },
        );
      });

      setCaja((c) => {
        if (Math.random() > 0.55) {
          const total = 9000 + Math.floor(Math.random() * 26000);
          const propina = Math.round(total * 0.1);
          const metodos = ["Tarjeta", "Efectivo", "Mixto"];
          const t: TicketCaja = {
            id: c.tickets.length ? (c.tickets[c.tickets.length - 1]?.id ?? 103) + 1 : 104,
            mesa: `Mesa ${String(1 + Math.floor(Math.random() * 12)).padStart(2, "0")}`,
            total,
            metodo: metodos[Math.floor(Math.random() * metodos.length)] ?? "Tarjeta",
            propina,
          };
          return {
            cobrado: c.cobrado + total,
            propinas: c.propinas + propina,
            tickets: [...c.tickets.slice(-3), t],
          };
        }
        return c;
      });

      setInv((items) =>
        items.map((it) =>
          Math.random() > 0.7
            ? {
                ...it,
                nivel: Math.max(6, Math.min(96, it.nivel - 4 + Math.floor(Math.random() * 9))),
              }
            : it,
        ),
      );
    }, 3000);
    return () => clearInterval(id);
  }, []);

  // Las secciones rotan solas como demo; un clic reinicia la cuenta.
  useEffect(() => {
    const id = setInterval(() => setTab((t) => (t + 1) % TABS.length), 7000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // Reloj en vivo.
  useEffect(() => {
    const update = () =>
      setClock(new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }));
    update();
    const id = setInterval(update, 20000);
    return () => clearInterval(id);
  }, []);

  const activo = TABS[tab] ?? TABS[0]!;
  return (
    <WindowChrome label={`${activo.win} · Casa Matriz`}>
      <div className="grid gap-0 md:grid-cols-[130px_1fr]">
        <aside className="hidden border-r-2 border-ink/10 bg-canvas/75 p-3 md:block">
          <div className="mb-4 flex items-center gap-2 font-display text-sm font-bold">
            <img
              src={BJRESTO_SAAS_ISOTIPO_URL}
              {...BJRESTO_SAAS_ISOTIPO_SIZE}
              decoding="async"
              alt=""
              aria-hidden="true"
              className="size-7 shrink-0 object-contain"
            />
            BJresto
          </div>
          <div className="space-y-1 text-[11px] font-semibold">
            {TABS.map((t, index) => (
              <button
                key={t.label}
                type="button"
                onClick={() => setTab(index)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors duration-150 ${index === tab ? "bg-ink text-canvas" : "text-ink/55 hover:bg-ink/10"}`}
              >
                <t.icon className="size-3 shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            ))}
          </div>
        </aside>
        <div className="min-w-0 p-3.5 sm:p-4">
          {/* Pestañas para pantallas pequeñas */}
          <div className="mb-2 flex gap-1.5 overflow-x-auto md:hidden">
            {TABS.map((t, index) => (
              <button
                key={t.label}
                type="button"
                onClick={() => setTab(index)}
                className={`shrink-0 rounded-full border-2 border-ink px-2.5 py-1 text-[9px] font-bold transition-colors ${index === tab ? "bg-ink text-canvas" : "bg-card"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-ink/45">
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-coral opacity-75" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-coral" />
                </span>
                Turno almuerzo · Hoy <span className="tabular-nums">{clock}</span>
              </p>
              <h3
                key={activo.head}
                className="mt-0.5 animate-fade-in font-display text-lg font-bold sm:text-xl"
              >
                {activo.head}
              </h3>
            </div>
            <span className="rounded-full border-2 border-ink bg-lime px-2 py-0.5 text-[9px] font-bold">
              Caja abierta
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            <StatCard value={stats.mesas} label="Mesas activas" />
            <StatCard value={stats.pedidos} label="Pedidos hoy" />
            <StatCard value={stats.ventas} label="Ventas" money />
            <StatCard value={stats.porPagar} label="Por pagar" />
          </div>

          {/* ---- Sección: Resumen ---- */}
          {tab === 0 && (
            <div className="animate-fade-in">
              <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {mesas.slice(0, 4).map(([name, status]) => (
                  <div
                    key={name}
                    className={`min-h-16 rounded-xl border-2 border-ink p-2.5 transition-transform duration-200 hover:-translate-y-0.5 hover:rotate-[-0.5deg] ${mesaTone[status]}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="truncate font-display text-[11px] font-bold">{name}</span>
                      <span
                        className={`size-1.5 shrink-0 rounded-full border border-ink bg-lime ${status === "Ocupada" ? "pulse" : ""}`}
                      />
                    </div>
                    <span className="mt-4 block text-[9px] font-bold text-ink/60">{status}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-ink bg-lila/35 px-3 py-2">
                <span className="flex items-center gap-2 text-[11px] font-bold">
                  <ClipboardList className="size-3.5" />
                  <span key={attention} className="animate-scale-in inline-block tabular-nums">
                    {attention}
                  </span>
                  pedidos requieren atención
                </span>
                <span className="text-[9px] font-bold underline underline-offset-2">
                  Abrir operación →
                </span>
              </div>
            </div>
          )}

          {/* ---- Sección: Mapa de mesas ---- */}
          {tab === 1 && (
            <div className="animate-fade-in">
              <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {mesas.map(([name, status]) => (
                  <div
                    key={name}
                    className={`min-h-16 rounded-xl border-2 border-ink p-2.5 transition-all duration-300 hover:-translate-y-0.5 hover:rotate-[-0.5deg] ${mesaTone[status]} ${status === "Por pagar" ? "shadow-[3px_3px_0_0_var(--color-ink)]" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="truncate font-display text-[11px] font-bold">{name}</span>
                      <span
                        className={`size-1.5 shrink-0 rounded-full border border-ink bg-lime ${status === "Ocupada" ? "pulse" : ""}`}
                      />
                    </div>
                    <span
                      key={status}
                      className="mt-4 block animate-scale-in text-[9px] font-bold text-ink/60"
                    >
                      {status}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-3 text-[9px] font-bold text-ink/60">
                {(["Libre", "Ocupada", "Por pagar"] as EstadoMesa[]).map((e) => (
                  <span key={e} className="flex items-center gap-1.5">
                    <i className={`size-2 rounded-full border border-ink ${mesaTone[e]}`} /> {e}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* ---- Sección: Cocina ---- */}
          {tab === 2 && (
            <div className="mt-3 grid animate-fade-in gap-1.5 sm:grid-cols-2">
              {comandas.map((c) => (
                <div
                  key={c.id}
                  className={`rounded-xl border-2 border-ink p-2.5 transition-colors duration-500 ${comandaTone[c.estado]} ${c.estado === "Listo" ? "shadow-[3px_3px_0_0_var(--color-ink)]" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-display text-[11px] font-bold">
                      Nº {c.id} · {c.mesa}
                    </span>
                    <span className="shrink-0 text-[9px] font-bold tabular-nums text-ink/55">
                      {c.min} min
                    </span>
                  </div>
                  <div className="mt-1.5 space-y-0.5">
                    {c.items.map(([nombre, cant]) => (
                      <p key={nombre} className="truncate text-[10px] font-semibold text-ink/75">
                        <span className="tabular-nums">{cant}×</span> {nombre}
                      </p>
                    ))}
                  </div>
                  <span
                    key={c.estado}
                    className="mt-2 inline-block animate-scale-in rounded-full border-2 border-ink bg-card px-2 py-0.5 text-[8px] font-bold"
                  >
                    {c.estado}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* ---- Sección: Caja ---- */}
          {tab === 3 && (
            <div className="mt-3 grid animate-fade-in gap-1.5 sm:grid-cols-[1.3fr_1fr]">
              <div className="rounded-xl border-2 border-ink bg-canvas/60 p-2.5">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-ink/45">
                  Últimos cobros
                </p>
                <div className="mt-1.5 space-y-1">
                  {caja.tickets.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-ink/15 bg-card px-2 py-1.5"
                    >
                      <span className="min-w-0 truncate text-[10px] font-bold">
                        {t.mesa} <span className="font-semibold text-ink/50">· {t.metodo}</span>
                      </span>
                      <span className="shrink-0 text-[10px] font-bold tabular-nums">
                        {clp(t.total)}
                        <span className="ml-1 font-semibold text-ink/45">
                          +{clp(t.propina)} prop.
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <CajaTotal value={caja.cobrado} label="Cobrado hoy" />
                <CajaTotal value={caja.propinas} label="Propinas" />
                <div className="rounded-lg border-2 border-ink bg-butter/60 px-2.5 py-1.5">
                  <strong className="block font-display text-sm tabular-nums">
                    {stats.porPagar}
                  </strong>
                  <span className="text-[9px] font-bold text-ink/50">Mesas por pagar</span>
                </div>
              </div>
            </div>
          )}

          {/* ---- Sección: Inventario ---- */}
          {tab === 4 && (
            <div className="mt-3 animate-fade-in space-y-1.5">
              {inv.map((it) => (
                <div
                  key={it.nombre}
                  className="rounded-lg border-2 border-ink bg-card px-2.5 py-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-[10px] font-bold">{it.nombre}</span>
                    <span className="shrink-0 text-[9px] font-bold tabular-nums text-ink/55">
                      {it.nivel}% · {it.unidad}
                      {it.nivel < it.minimo && (
                        <span className="ml-1.5 rounded-full border-2 border-ink bg-coral/80 px-1.5 py-px text-[8px] font-bold text-ink">
                          Bajo mínimo
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full border border-ink/20 bg-canvas">
                    <div
                      className={`h-full rounded-full transition-[width] duration-700 ${it.nivel < it.minimo ? "bg-coral" : "bg-lime"}`}
                      style={{ width: `${it.nivel}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </WindowChrome>
  );
}

/** Línea de total de caja con número que cuenta solo. */
function CajaTotal({ value, label }: { value: number; label: string }) {
  const shown = useCountUp(value);
  return (
    <div className="rounded-lg border-2 border-ink bg-canvas px-2.5 py-1.5">
      <strong className="block truncate whitespace-nowrap font-display text-sm tabular-nums">
        {clp(shown)}
      </strong>
      <span className="text-[9px] font-bold text-ink/50">{label}</span>
    </div>
  );
}

export function BrandScreen() {
  return (
    <WindowChrome label="Personalización · Sucursal Las Condes">
      <div className="grid gap-3 p-3.5 sm:p-4 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-xl border-2 border-ink bg-lime/15 p-3">
          <div className="flex items-center justify-between">
            <span className="rounded-full border border-ink bg-card px-2 py-0.5 text-[8px] font-bold">
              Vista cliente · QR
            </span>
            <QrCode className="size-4" />
          </div>
          <div className="mt-4 text-center">
            <div className="mx-auto grid size-11 place-items-center rounded-xl border-2 border-ink bg-butter font-display text-lg font-bold shadow-[3px_3px_0_0_var(--color-ink)]">
              B
            </div>
            <h3 className="mt-2 font-display text-xl font-bold">Bambú</h3>
            <p className="text-[11px] text-ink/60">cocina de barrio · Las Condes</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-1.5">
            <div className="rounded-lg border-2 border-ink bg-card p-1.5">
              <img
                src={menuPhoto.url}
                alt="Bao de cerdo en una mesa gastronómica"
                loading="lazy"
                width={1536}
                height={1024}
                className="h-16 w-full rounded-md object-cover object-left"
              />
              <span className="mt-1.5 block text-[9px] font-bold">Bao de cerdo</span>
            </div>
            <div className="rounded-lg border-2 border-ink bg-card p-1.5">
              <img
                src="/marketing/tumarca-ramen-bambu.webp"
                alt="Ramen miso con huevo, nori y cebollín"
                loading="lazy"
                width={1200}
                height={900}
                className="h-16 w-full rounded-md object-cover"
              />
              <span className="mt-1.5 block text-[9px] font-bold">Ramen miso</span>
            </div>
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-ink/45">
                Identidad del local
              </p>
              <h3 className="mt-0.5 font-display text-lg font-bold">Tu marca, dentro del flujo.</h3>
            </div>
            <LayoutDashboard className="size-4 text-coral" aria-hidden />
          </div>
          {[
            ["Logo y portada", "Bambú · cocina de barrio"],
            ["Paleta activa", "Verde jardín + coral"],
            ["Carta pública", "7 categorías · 42 productos"],
            ["Landing tipo blog", "Eventos · novedades · reservas"],
            ["Clientes frecuentes", "Tarjeta de beneficios activa"],
          ].map(([name, value], index) => (
            <div
              key={name}
              className="flex items-center justify-between gap-3 rounded-lg border-2 border-ink/10 bg-canvas px-3 py-2"
            >
              <div>
                <span className="block text-[9px] font-bold uppercase tracking-wide text-ink/45">
                  {name}
                </span>
                <span className="mt-0.5 block text-xs font-bold">{value}</span>
              </div>
              <span
                className={`grid size-6 place-items-center rounded-md border-2 border-ink ${index === 3 ? "bg-lime" : "bg-card"}`}
              >
                <Check className="size-3" />
              </span>
            </div>
          ))}
        </div>
      </div>
    </WindowChrome>
  );
}

function RoleFlow() {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
      {roleSteps.map(({ icon: Icon, role, action, tone }, index) => (
        <div
          key={role}
          className="relative rounded-xl border-2 border-ink bg-card p-3.5 shadow-[3px_3px_0_0_var(--color-ink)]"
        >
          <div className={`grid size-9 place-items-center rounded-lg border-2 border-ink ${tone}`}>
            <Icon className="size-4" />
          </div>
          <p className="mt-3 text-[9px] font-bold uppercase tracking-[0.18em] text-ink/45">
            Paso 0{index + 1}
          </p>
          <h3 className="mt-0.5 font-display text-lg font-bold">{role}</h3>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink/65">{action}.</p>
          {index < roleSteps.length - 1 ? (
            <ArrowRight className="absolute -right-3 top-8 z-10 hidden size-5 rounded-full border-2 border-ink bg-card p-0.5 lg:block" />
          ) : null}
        </div>
      ))}
    </div>
  );
}

function InfoHoverCard({ children, info }: { children: ReactNode; info: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="group relative">
      {children}
      <button
        type="button"
        aria-expanded={open}
        aria-label="Mostrar más información"
        onClick={() => setOpen((value) => !value)}
        className="absolute right-2 top-2 grid size-8 place-items-center rounded-full border-2 border-ink bg-card text-sm font-bold shadow-[2px_2px_0_0_var(--color-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        i
      </button>
      <div
        role="status"
        className={`pointer-events-none absolute inset-0 flex items-end rounded-lg bg-ink/90 p-4 text-xs font-semibold leading-relaxed text-canvas transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"}`}
      >
        {info}
      </div>
    </div>
  );
}

function RealAppFrame() {
  return (
    <div className="overflow-hidden rounded-2xl border-2 border-ink bg-card shadow-[5px_5px_0_0_var(--color-ink)]">
      <div className="flex items-center justify-between border-b-2 border-ink bg-canvas px-3.5 py-2 text-[9px] font-bold uppercase tracking-[0.16em] text-ink/55">
        <span className="flex items-center gap-2">
          <span className="flex gap-1">
            <i className="size-1.5 rounded-full bg-coral" />
            <i className="size-1.5 rounded-full bg-butter" />
            <i className="size-1.5 rounded-full bg-lime" />
          </span>
          Captura real · carta pública
        </span>
        <span className="hidden sm:inline">Demo QA · datos de prueba</span>
      </div>
      <div className="bg-[#efece3] p-2">
        <img
          src="/marketing/carta-real-demo.webp"
          alt="Captura real de la carta pública de la demo"
          loading="lazy"
          decoding="async"
          width={1200}
          height={800}
          className="h-[200px] w-full rounded-lg border-2 border-ink/15 object-cover object-top sm:h-[260px]"
        />
      </div>
    </div>
  );
}

export function SlideHeading({
  eyebrow,
  title,
  text,
  dark,
}: {
  eyebrow: string;
  title: string;
  text?: string;
  dark?: boolean;
}) {
  return (
    <div className="max-w-2xl">
      <p
        className={`text-[10px] font-bold uppercase tracking-[0.2em] ${dark ? "text-butter" : "text-coral"}`}
      >
        {eyebrow}
      </p>
      <h2 className="mt-2 font-display text-3xl font-bold leading-[1.02] sm:text-4xl lg:text-[2.6rem]">
        {title}
      </h2>
      {text ? (
        <p
          className={`mt-3 max-w-lg text-sm leading-relaxed ${dark ? "text-canvas/65" : "text-ink/65"}`}
        >
          {text}
        </p>
      ) : null}
    </div>
  );
}

const slideLabels = [
  "Portada",
  "El producto",
  "Ingreso de turno",
  "Finanzas",
  "Vista de garzón",
  "Tu marca",
  "Cómo funciona",
  "Preguntas frecuentes",
  "La diferencia",
  "Siguiente paso",
];

const navigationLinks = [
  ["Portada", "/"],
  ["El producto", "/elproducto"],
  ["Tu marca", "/tumarca"],
  ["Cómo funciona", "/como-funciona"],
  ["Preguntas frecuentes", "/preguntasfrecuentes"],
  ["La diferencia", "/diferencia"],
  ["Siguiente paso", "/demo"],
] as const;

function CreatorSignature({ compact = false }: { compact?: boolean }) {
  return (
    <a
      href="https://informaticabj.app"
      target="_blank"
      rel="noopener noreferrer"
      className={`flex items-center gap-3 transition-opacity hover:opacity-75 ${compact ? "mt-6" : "mt-8 border-t border-ink/15 pt-5"}`}
      aria-label="Visitar BJ Servicios Informáticos SpA"
    >
      <img
        src={LEGACY_CORPORATE_LOGO_URL}
        alt="Logo de BJ Servicios Informáticos SpA"
        width={768}
        height={768}
        loading={compact ? "eager" : "lazy"}
        decoding="async"
        className={`${compact ? "size-16" : "size-24"} shrink-0 rounded-full object-contain`}
      />
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-widest text-ink/60">
          Un producto creado por
        </p>
        <p className="mt-1 font-display text-sm font-bold sm:text-base">
          BJ Servicios Informáticos SpA
        </p>
      </div>
    </a>
  );
}

export function PresentacionPage() {
  const [index, setIndex] = useState(0);
  const [visualVariant, setVisualVariant] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const total = slideLabels.length;
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    setVisualVariant(Math.floor(Math.random() * 3));
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileNavOpen]);

  const go = useCallback(
    (next: number) => {
      const target = Math.min(total - 1, Math.max(0, next));
      setIndex(target);
      sectionRefs.current[target]?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [total],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") go(index + 1);
      if (event.key === "ArrowLeft" || event.key === "PageUp") go(index - 1);
      if (event.key === "Home") go(0);
      if (event.key === "End") go(total - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index, total]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        const nextIndex = visible?.target.getAttribute("data-slide-index");
        if (nextIndex) setIndex(Number(nextIndex));
      },
      { rootMargin: "-18% 0px -62% 0px", threshold: [0.1, 0.35, 0.65] },
    );
    sectionRefs.current.forEach((section) => section && observer.observe(section));
    return () => observer.disconnect();
  }, []);

  const slides = [
    // 1 · Portada
    <div key="portada" className="relative z-10 mx-auto w-full max-w-6xl py-8 sm:py-12">
      <div className="max-w-xl">
        <h1 className="mt-4 font-display text-5xl font-bold leading-none sm:text-6xl lg:text-7xl">
          Software para restaurantes, cafés y bares<span className="text-coral">.</span>
        </h1>
        <p className="mt-3 max-w-md font-display text-2xl font-bold leading-tight sm:text-3xl">
          Menos piezas sueltas. Más restaurante.
        </p>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-ink/70 sm:text-base">
          BJresto gestiona tu restaurante, bar o café desde dentro hacia afuera: organización,
          pedidos, comandas, precios y cuadres de caja en un mismo lugar, con una carta digital y
          landing page para que tus clientes conozcan tu negocio.
        </p>
        <div className="mt-5 flex flex-wrap gap-2.5">
          <Link
            to="/demo"
            className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-ink px-4 py-2.5 text-sm font-bold text-canvas shadow-[4px_4px_0_0_var(--color-coral)] transition-transform hover:-translate-y-0.5"
          >
            Ver cómo funciona <ArrowRight className="size-4" />
          </Link>
          <Button
            type="button"
            onClick={() => go(1)}
            className="cta-pulse inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-coral px-4 py-2.5 text-sm font-bold text-canvas"
          >
            Explorar producto <ArrowRight className="size-4" />
          </Button>
        </div>
        <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 text-[10px] font-bold text-ink/55">
          <span className="flex items-center gap-1.5">
            <Check className="size-3 text-lime" /> Multi-sucursal
          </span>
          <span className="flex items-center gap-1.5">
            <Check className="size-3 text-lime" /> Roles y auditoría
          </span>
          <span className="flex items-center gap-1.5">
            <Check className="size-3 text-lime" /> Carta QR
          </span>
        </div>
      </div>
      <p className="mt-10 flex items-center gap-2 text-xs font-bold text-ink/70">
        <ArrowRight className="size-4 text-coral" /> A continuación: tu operación, en vivo.
      </p>
      <CreatorSignature compact />
    </div>,

    // 2 · El producto
    <div key="producto" className="mx-auto w-full max-w-6xl">
      <div className="grid items-center gap-6 lg:grid-cols-2">
        <SlideHeading
          eyebrow="Una sola operación"
          title="La experiencia del cliente y la del equipo dejan de competir."
          text="La carta pública alimenta el pedido. El pedido alimenta la cocina. La cocina alimenta la caja. Y cada paso deja contexto para la siguiente decisión."
        />
        <OperationsScreen />
      </div>
      <div className="mt-5 grid gap-2.5 md:grid-cols-3">
        {featureCards.map((item, cardIndex) => (
          <InfoHoverCard key={item.title} info={item.info}>
            <div
              key={item.title}
              className={`overflow-hidden rounded-lg border border-ink/20 ${item.tone}`}
            >
              <img
                src={
                  cardIndex === 0
                    ? menuPhoto.url
                    : cardIndex === 1
                      ? kitchenPhoto.url
                      : restaurantPhoto.url
                }
                alt={
                  cardIndex === 0
                    ? "Platos y bebidas para una carta atractiva"
                    : cardIndex === 1
                      ? "Cocina y encargado coordinando el turno"
                      : "Un restaurante con atención en salón"
                }
                loading="lazy"
                decoding="async"
                width={1536}
                height={1024}
                className="h-28 w-full object-cover sm:h-32"
              />
              <div className="p-3.5">
                <item.icon className="size-6" />
                <p className="mt-4 text-[9px] font-bold uppercase tracking-[0.18em] text-ink/55">
                  {item.eyebrow}
                </p>
                <h3 className="mt-1.5 font-display text-lg font-bold leading-tight">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-ink/65">{item.text}</p>
              </div>
            </div>
          </InfoHoverCard>
        ))}
      </div>
    </div>,

    // 3 · Ingreso de turno
    <div
      key="ingreso-turno"
      className="mx-auto grid w-full max-w-6xl items-center gap-7 lg:grid-cols-[0.9fr_1.1fr]"
    >
      <div>
        <h2 className="max-w-xl font-display text-3xl font-bold leading-[1.02] sm:text-4xl lg:text-[2.6rem]">
          El turno empieza con una entrada clara para cada persona.
        </h2>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink/65 sm:text-base">
          La pantalla real de BJresto permite que el equipo encuentre su local con su RUT y continúe
          con un PIN obligatorio. Menos confusiones al abrir, más trazabilidad durante toda la
          jornada.
        </p>
        <div className="mt-6 grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
          {[
            {
              icon: Users,
              title: "Cada rol en su lugar",
              text: "Garzones, cocina, caja y encargados entran al flujo que les corresponde.",
            },
            {
              icon: LockKeyhole,
              title: "Acceso protegido",
              text: "El PIN obligatorio agrega una capa simple de control para el equipo.",
            },
            {
              icon: Check,
              title: "Contexto desde el inicio",
              text: "La sucursal y el turno quedan definidos antes de tomar el primer pedido.",
            },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-3 rounded-xl border-2 border-ink/15 bg-card p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg border-2 border-ink bg-lime">
                <Icon className="size-4" aria-hidden />
              </span>
              <div>
                <h3 className="font-display text-sm font-bold">{title}</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-ink/60">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <figure className="mx-auto w-full max-w-[440px] rounded-2xl border-2 border-ink bg-card p-2 shadow-[5px_5px_0_0_var(--color-ink)] sm:p-3">
        <div className="flex items-center justify-between gap-3 border-b-2 border-ink/10 px-2 pb-2 text-[9px] font-bold uppercase tracking-[0.16em] text-ink/50">
          <span>Producto real · acceso del equipo</span>
          <span className="rounded-full bg-lime px-2 py-1 text-ink">RUT + PIN</span>
        </div>
        <img
          src="/assets/product/ingreso-turno.webp"
          alt="Pantalla real de BJresto para ingresar al turno con RUT y PIN"
          loading="lazy"
          decoding="async"
          width={1032}
          height={1220}
          className="mx-auto mt-3 max-h-[56svh] w-auto max-w-full rounded-xl border-2 border-ink/10 object-contain object-top"
        />
        <figcaption className="px-2 pt-2 text-[10px] font-semibold leading-relaxed text-ink/55">
          Un acceso pensado para comenzar el turno en segundos y mantener la operación asociada a la
          sucursal correcta.
        </figcaption>
      </figure>
    </div>,

    // 4 · Finanzas de la sucursal
    <div
      key="finanzas"
      className="mx-auto grid w-full max-w-6xl items-center gap-7 lg:grid-cols-[0.8fr_1.2fr]"
    >
      <div>
        <h2 className="max-w-xl font-display text-3xl font-bold leading-[1.02] sm:text-4xl lg:text-[2.6rem]">
          Vender más sirve cuando entiendes cuánto queda.
        </h2>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink/65 sm:text-base">
          Finanzas de la sucursal reúne ventas, IVA, propinas, costos, comisiones, margen y utilidad
          estimada para que el cierre deje de depender de planillas desconectadas.
        </p>
        <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
          {[
            {
              icon: BarChart3,
              title: "Ventas y margen",
              text: "Compara el rendimiento por periodo, producto, mesa y garzón.",
            },
            {
              icon: ReceiptText,
              title: "Costos reales",
              text: "Ordena mercadería, gastos, comisiones y costos fijos.",
            },
            {
              icon: Check,
              title: "Utilidad estimada",
              text: "Convierte la venta diaria en una señal clara para decidir.",
            },
            {
              icon: LockKeyhole,
              title: "Contexto por sucursal",
              text: "Cada número mantiene el local y el periodo que estás revisando.",
            },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-xl border-2 border-ink/15 bg-card p-3">
              <Icon className="size-5 text-coral" aria-hidden />
              <h3 className="mt-3 font-display text-sm font-bold">{title}</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-ink/60">{text}</p>
            </div>
          ))}
        </div>
      </div>
      <figure className="mx-auto w-full rounded-2xl border-2 border-ink bg-card p-2 shadow-[5px_5px_0_0_var(--color-ink)] sm:p-3">
        <div className="flex items-center justify-between gap-3 border-b-2 border-ink/10 px-2 pb-2 text-[9px] font-bold uppercase tracking-[0.16em] text-ink/50">
          <span>Producto real · finanzas de la sucursal</span>
          <span className="rounded-full bg-butter px-2 py-1 text-ink">BDM Lounge</span>
        </div>
        <img
          src="/assets/product/finanzas-sucursal.webp"
          alt="Pantalla real de BJresto con ventas, márgenes, costos y utilidad de una sucursal"
          loading="lazy"
          decoding="async"
          width={2048}
          height={1107}
          className="mt-3 aspect-[2048/1107] w-full rounded-xl border-2 border-ink/10 object-cover object-top"
        />
        <figcaption className="px-2 pt-2 text-[10px] font-semibold leading-relaxed text-ink/55">
          Una vista para conversar con datos: cuánto vendiste, cuánto costó operar y cuál es la
          utilidad estimada del periodo.
        </figcaption>
      </figure>
    </div>,

    // 5 · Vista de garzón
    <div
      key="garzon"
      className="mx-auto grid w-full max-w-6xl items-center gap-7 lg:grid-cols-[0.8fr_1.2fr]"
    >
      <div>
        <h2 className="max-w-xl font-display text-3xl font-bold leading-[1.02] sm:text-4xl lg:text-[2.6rem]">
          El garzón ve sus mesas, no una maraña de mensajes.
        </h2>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink/65 sm:text-base">
          La vista de garzón concentra mapa de mesas, estados, comensales, productos y cobro en el
          mismo lugar. Cada persona sabe qué atender y el encargado conserva el control del turno.
        </p>
        <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
          {[
            {
              icon: Utensils,
              title: "Mapa en tiempo real",
              text: "Mesas libres, ocupadas, por cobrar y pedidos en curso sin perder contexto.",
            },
            {
              icon: Users,
              title: "Equipo visible",
              text: "Asignaciones claras para repartir mesas y saber quién está a cargo.",
            },
            {
              icon: ReceiptText,
              title: "Cobro desde la mesa",
              text: "El ticket, los comensales y la cuenta quedan disponibles en la misma vista.",
            },
            {
              icon: Check,
              title: "Menos cruces",
              text: "El estado de cada pedido acompaña al equipo hasta la entrega y el cierre.",
            },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-xl border-2 border-ink/15 bg-card p-3">
              <Icon className="size-5 text-coral" aria-hidden />
              <h3 className="mt-3 font-display text-sm font-bold">{title}</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-ink/60">{text}</p>
            </div>
          ))}
        </div>
      </div>
      <figure className="mx-auto w-full rounded-2xl border-2 border-ink bg-card p-2 shadow-[5px_5px_0_0_var(--color-ink)] sm:p-3">
        <div className="flex items-center justify-between gap-3 border-b-2 border-ink/10 px-2 pb-2 text-[9px] font-bold uppercase tracking-[0.16em] text-ink/50">
          <span>Producto real · mapa de mesas</span>
          <span className="rounded-full bg-lime px-2 py-1 text-ink">Vista garzón</span>
        </div>
        <img
          src="/assets/product/garzon-mapa-mesas.webp"
          alt="Vista real de garzón en BJresto con mapa de mesas, estados y cuenta activa"
          loading="lazy"
          decoding="async"
          width={2048}
          height={1064}
          className="mt-3 aspect-[2048/1064] w-full rounded-xl border-2 border-ink/10 object-cover object-top"
        />
        <figcaption className="px-2 pt-2 text-[10px] font-semibold leading-relaxed text-ink/55">
          La operación del salón en una sola mirada, desde repartir mesas hasta cobrar la cuenta.
        </figcaption>
      </figure>
    </div>,

    // 6 · Tu marca
    <div key="marca" className="mx-auto w-full max-w-4xl">
      <div>
        <SlideHeading
          eyebrow="Tu marca también opera"
          title="No parezcas un software genérico."
          text="Cada local puede tener su identidad, su carta, sus reglas y su ritmo. BJresto adapta la tecnología al negocio, no al revés."
        />
        <div className="mt-5 grid grid-cols-[1.3fr_0.7fr] gap-2">
          <img
            src={presentationBrandPhoto}
            alt="Presentación de platos y bebidas con identidad propia"
            loading="lazy"
            decoding="async"
            width={1536}
            height={1024}
            className="aspect-[16/7] w-full rounded-lg object-cover"
          />
          <img
            src={presentationBrandDetailPhoto}
            alt="Carta visual de un restaurante"
            loading="lazy"
            decoding="async"
            width={893}
            height={768}
            className="aspect-[4/7] w-full rounded-lg object-cover"
          />
        </div>
        <div className="mt-5 space-y-2">
          {differentiators.map((item) => (
            <div key={item} className="flex items-start gap-2.5 text-xs font-semibold">
              <span className="mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full border-2 border-ink bg-lime">
                <Check className="size-2.5" />
              </span>
              {item}
            </div>
          ))}
        </div>
      </div>
    </div>,

    // 7 · Cómo funciona
    <div key="flujo" className="mx-auto w-full max-w-6xl">
      <SlideHeading
        eyebrow="Flujo E2E · una misma sucursal"
        title="Del primer toque al cierre, todos ven lo que necesitan."
        text="Cada rol trabaja sobre el mismo contexto: la carta atrae, el pedido se ordena, cocina produce, caja concilia y el encargado decide."
      />
      <div className="mt-5 grid gap-2 sm:grid-cols-[1.35fr_0.65fr]">
        <img
          src={presentationFlowPhoto}
          alt="Chef y encargada coordinando pedidos en la cocina"
          loading="lazy"
          decoding="async"
          width={1536}
          height={1024}
          className="aspect-[16/6] max-h-56 w-full rounded-lg object-cover object-center"
        />
        <img
          src={presentationDifferencePhoto}
          alt="Equipo atendiendo el salón durante el turno"
          loading="lazy"
          decoding="async"
          width={1792}
          height={1008}
          className="aspect-[16/6] max-h-56 w-full rounded-lg object-cover object-center"
        />
      </div>
      <div className="mt-7">
        <RoleFlow />
      </div>
    </div>,

    // 8 · FAQ comercial y SEO
    <div key="faq" className="mx-auto w-full max-w-6xl">
      <RoiTeaser />
      <ProductFaq />
    </div>,

    // 9 · La diferencia
    <div key="diferencia" className="mx-auto w-full max-w-6xl">
      <SlideHeading
        dark
        eyebrow="Lo que no encuentras junto"
        title="Un restaurante no necesita más dashboards. Necesita menos fricción."
        text="La ventaja no es sumar funciones por sumar. Es que la misma sucursal mantenga su contexto desde el QR hasta el cierre de caja, con seguridad y claridad para cada rol."
      />
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <img
          src={presentationClosingPhoto}
          alt="Equipo del restaurante trabajando con una misma información"
          loading="lazy"
          decoding="async"
          width={1536}
          height={1024}
          className="aspect-[16/7] max-h-64 w-full rounded-lg object-cover"
        />
        <img
          src={presentationCtaPhoto}
          alt="Experiencia de carta y productos visible para el cliente"
          loading="lazy"
          decoding="async"
          width={1536}
          height={1024}
          className="aspect-[16/7] max-h-64 w-full rounded-lg object-cover"
        />
      </div>
      <div className="mt-7 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {differentiatorCards.map(({ icon: Icon, label, info }) => (
          <InfoHoverCard key={label} info={info}>
            <div className="rounded-xl border-2 border-canvas/20 bg-canvas/5 p-3.5">
              <Icon className="size-5 text-butter" />
              <span className="mt-5 block font-display text-base font-bold">{label}</span>
            </div>
          </InfoHoverCard>
        ))}
      </div>
    </div>,

    // 10 · Siguiente paso
    <div key="cta" className="mx-auto w-full max-w-4xl">
      <div>
        <div className="mb-6 grid grid-cols-[1.25fr_0.75fr] gap-2">
          <img
            src={presentationDemoPhoto}
            alt="Atención en mesa con una tablet durante el turno"
            loading="lazy"
            decoding="async"
            width={1792}
            height={1008}
            className="aspect-[16/6] w-full rounded-lg object-cover object-right"
          />
          <img
            src={cartaRealPhoto}
            alt="Detalle de una carta visual lista para compartir"
            loading="lazy"
            decoding="async"
            width={893}
            height={768}
            className="aspect-[16/6] w-full rounded-lg object-cover"
          />
        </div>
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-ink/55">
          Siguiente paso
        </p>
        <h2 className="mt-3 max-w-2xl font-display text-3xl font-bold leading-[1.02] sm:text-5xl">
          Prueba la operación con tu propio restaurante.
        </h2>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink/70 sm:text-base">
          Solicita una demo de 7 días. El equipo prepara una configuración inicial y te acompaña
          para que veas el valor en el turno real.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            to="/demo"
            className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-ink bg-ink px-5 py-3 text-sm font-bold text-canvas shadow-[4px_4px_0_0_var(--color-coral)] transition-transform hover:-translate-y-0.5"
          >
            Quiero mi demo <ArrowRight className="size-4" />
          </Link>
          <span className="text-[11px] font-bold text-ink/55">
            7 días · configuración incluida · sin compromiso
          </span>
        </div>
        <CreatorSignature />
      </div>
    </div>,
  ];

  const darkSlide = index === 8;

  return (
    <>
      <main
        className={`presentation-variant-${visualVariant} min-h-screen overflow-x-hidden transition-colors duration-500 ${
          darkSlide ? "bg-ink text-canvas" : "bg-canvas text-ink"
        }`}
      >
        <nav
          className={`sticky top-0 z-30 mx-auto flex w-full max-w-7xl items-center justify-between gap-4 border-b bg-card/90 px-5 py-4 backdrop-blur sm:px-8 ${
            darkSlide ? "border-b border-canvas/15" : "border-b border-ink/10"
          }`}
        >
          <Link
            to="/presentacion"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap font-display text-lg font-bold"
          >
            <img
              src={darkSlide ? BJRESTO_SAAS_ISOTIPO_ON_DARK_URL : BJRESTO_SAAS_ISOTIPO_URL}
              {...BJRESTO_SAAS_ISOTIPO_SIZE}
              decoding="async"
              fetchPriority="high"
              alt=""
              aria-hidden="true"
              className="size-8 shrink-0 object-contain"
            />
            BJresto
          </Link>
          <button
            type="button"
            className="presentation-mobile-toggle xl:hidden"
            aria-expanded={mobileNavOpen}
            aria-controls="presentation-section-nav"
            aria-label={
              mobileNavOpen ? "Cerrar navegación de secciones" : "Abrir navegación de secciones"
            }
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            {mobileNavOpen ? (
              <X className="size-5" aria-hidden />
            ) : (
              <Menu className="size-5" aria-hidden />
            )}
          </button>
          <nav
            aria-label="Secciones de la presentación"
            className="hidden flex-col gap-1 text-[11px] font-bold xl:flex xl:flex-row"
          >
            {navigationLinks.map(([label, href]) => (
              <Link
                key={href}
                to={href as never}
                activeOptions={{ exact: true }}
                className={`rounded-full px-3 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral ${
                  darkSlide
                    ? "text-canvas/60 hover:text-canvas aria-[current=page]:bg-canvas aria-[current=page]:text-ink"
                    : "text-ink/60 hover:text-ink aria-[current=page]:bg-ink aria-[current=page]:text-canvas"
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="presentation-header-actions hidden shrink-0 flex-wrap justify-end gap-2 xl:flex">
            <EntryAccessLink />
            <Link
              to="/demo"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-lime px-3 py-2 text-xs font-bold text-ink shadow-[3px_3px_0_0_var(--color-ink)] transition-transform hover:-translate-y-0.5"
            >
              <span className="presentation-demo-label">Solicitar demo</span>
              <span className="presentation-demo-short">Demo</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </nav>

        {mobileNavOpen ? (
          <div
            className="presentation-mobile-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="presentation-mobile-dialog-title"
          >
            <button
              type="button"
              className="presentation-mobile-backdrop"
              aria-label="Cerrar navegación"
              onClick={() => setMobileNavOpen(false)}
            />
            <div className="presentation-mobile-panel">
              <h2 id="presentation-mobile-dialog-title" className="sr-only">
                Navegación de BJresto
              </h2>
              <nav
                id="presentation-section-nav"
                aria-label="Secciones de la presentación"
                className="flex flex-col gap-1 text-sm font-bold"
              >
                {navigationLinks.map(([label, href]) => (
                  <Link
                    key={href}
                    to={href as never}
                    activeOptions={{ exact: true }}
                    onClick={() => setMobileNavOpen(false)}
                    className={`rounded-xl px-4 py-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral ${
                      darkSlide
                        ? "text-canvas/75 hover:bg-canvas/10 hover:text-canvas"
                        : "text-ink/75 hover:bg-ink/5 hover:text-ink"
                    }`}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
              <div className="presentation-mobile-actions">
                <EntryAccessLink />
                <Link
                  to="/demo"
                  onClick={() => setMobileNavOpen(false)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-ink bg-lime px-3 py-2 text-xs font-bold text-ink shadow-[3px_3px_0_0_var(--color-ink)]"
                >
                  Solicitar demo <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </div>
          </div>
        ) : null}

        <div role="region" aria-label="Presentación BJresto">
          {slides.map((slide, i) => (
            <section
              key={i}
              id={`slide-${i}`}
              ref={(section) => {
                sectionRefs.current[i] = section;
              }}
              data-slide-index={i}
              aria-label={`Presentación: ${slideLabels[i]}`}
              className={`presentation-section relative min-h-[calc(100dvh-5.25rem)] scroll-mt-20 overflow-hidden px-4 py-12 sm:px-8 sm:py-16 ${
                i === 5 ? "bg-ink text-canvas" : "bg-canvas text-ink"
              } ${i === index ? "presentation-section-active" : ""}`}
            >
              {i === 0 ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                >
                  <img
                    src={presentationHeroPhoto}
                    alt=""
                    fetchPriority="high"
                    decoding="async"
                    width={1792}
                    height={1008}
                    className="h-full w-full object-cover object-[65%_center]"
                  />
                  <div className="presentation-photo-veil absolute inset-0" />
                </div>
              ) : null}
              <div className="relative flex min-h-full">
                <div className="m-auto w-full">{slide}</div>
              </div>
            </section>
          ))}
        </div>
        <p aria-live="polite" className="sr-only">
          Sección {index + 1} de {total}: {slideLabels[index]}
        </p>
      </main>
      <PublicFooter />
    </>
  );
}
