import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  CalendarDays,
  Check,
  ChefHat,
  ClipboardCheck,
  Loader2,
  MessageCircle,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Store,
  UtensilsCrossed,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { solicitarDemo, type DemoSolicitudRecibida } from "@/lib/demo";
import {
  BJRESTO_SAAS_ISOTIPO_SIZE,
  BJRESTO_SAAS_ISOTIPO_URL,
  BJRESTO_SAAS_WORDMARK_URL,
} from "@/components/brand-assets";
import { WhatsAppTarjeta } from "@/components/soporte/WhatsAppSoporte";

const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/demo")({
  head: () => ({
    meta: [
      {
        name: "keywords",
        content:
          "demo software para restaurantes, software de gestión para restaurantes, demo BJresto",
      },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Demo de software para restaurantes | BJresto" },
      {
        name: "description",
        content:
          "Solicita una demo de BJresto para tu restaurante, café o bar. Prueba 7 días sin tarjeta y recibe confirmación del equipo por WhatsApp.",
      },
      { property: "og:title", content: "Demo de software para restaurantes | BJresto" },
      {
        property: "og:description",
        content:
          "Solicita una demo de BJresto para tu restaurante, café o bar. Prueba 7 días sin tarjeta y recibe confirmación del equipo por WhatsApp.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://bjresto.com/demo" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "robots", content: "index, follow" },
      { name: "twitter:title", content: "Demo de software para restaurantes | BJresto" },
      {
        name: "twitter:description",
        content:
          "Solicita una demo de BJresto para tu restaurante, café o bar. Prueba 7 días sin tarjeta y recibe confirmación del equipo por WhatsApp.",
      },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
    ],
    links: [{ rel: "canonical", href: "https://bjresto.com/demo" }],
  }),
  component: DemoPage,
});

const field =
  "mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-sm outline-none transition focus:shadow-[3px_3px_0_0_var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-60";
const label = "block text-[11px] font-semibold uppercase tracking-wide text-ink/60";
const button =
  "inline-flex items-center justify-center gap-2 rounded-xl border-2 border-ink bg-lime px-4 py-3 font-display text-sm font-bold shadow-[3px_3px_0_0_var(--color-ink)] transition-transform hover:-translate-y-px active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60";

function DemoPage() {
  const [solicitud, setSolicitud] = useState<DemoSolicitudRecibida | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    nombre: "",
    email: "",
    telefono: "",
    negocio: "",
    sucursal: "Casa matriz",
    ciudad: "",
    tipoNegocio: "",
    mensaje: "",
    aceptaPrivacidad: false,
    honeypot: "",
  });

  const set = (key: keyof typeof form, value: string | boolean) =>
    setForm((actual) => ({ ...actual, [key]: value }));

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const creada = await solicitarDemo(form);
      setSolicitud(creada);
      toast.success("Solicitud recibida");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      const message = e instanceof Error ? e.message : "No pudimos registrar tu solicitud";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  function avanzar() {
    setError("");
    if (step === 1) {
      if (!form.nombre.trim() || !form.email.trim() || !form.telefono.trim()) {
        setError("Completa tu nombre, correo y WhatsApp para continuar.");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
        setError("Revisa tu correo: no parece una dirección válida.");
        return;
      }
      if (form.telefono.replace(/\D/g, "").length < 8) {
        setError("Revisa tu WhatsApp: escribe el número completo, con código de país si puedes.");
        return;
      }
    }
    if (step === 2 && (!form.negocio.trim() || !form.tipoNegocio)) {
      setError("Cuéntanos el nombre y tipo de tu negocio para preparar una demo útil.");
      return;
    }
    setStep((actual) => Math.min(3, actual + 1));
  }

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-canvas text-ink">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full border-2 border-ink/10 bg-lime/20"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-40 -left-32 size-96 rounded-full border-2 border-ink/10 bg-butter/30"
      />

      <nav className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Link to="/demo" className="flex items-center gap-2 font-display text-lg font-bold">
          <img
            src={BJRESTO_SAAS_ISOTIPO_URL}
            {...BJRESTO_SAAS_ISOTIPO_SIZE}
            decoding="async"
            fetchPriority="high"
            alt=""
            aria-hidden="true"
            className="size-10 shrink-0 object-contain"
          />
          BJresto
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to="/presentacion"
            className="hidden rounded-xl border-2 border-ink bg-butter px-3 py-2 text-xs font-bold transition-transform hover:-translate-y-px sm:inline-flex sm:items-center"
          >
            Ver presentación
          </Link>
          <Link
            to="/auth"
            className="rounded-xl border-2 border-ink bg-card px-3 py-2 text-xs font-semibold transition-transform hover:-translate-y-px"
          >
            Ya tengo acceso <ArrowRight className="ml-1 inline size-3.5" aria-hidden />
          </Link>
        </div>
      </nav>

      {solicitud ? (
        <SuccessView solicitud={solicitud} />
      ) : (
        <div className="relative mx-auto grid max-w-6xl gap-6 px-5 pb-12 pt-4 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-10 lg:pt-8">
          <section className="order-2 space-y-4 motion-safe:animate-[bj-fade-up_500ms_ease-out_100ms_both] lg:order-1 lg:sticky lg:top-8">
            <div className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-butter px-3 py-1.5 text-xs font-bold">
              <CalendarDays className="size-3.5" aria-hidden /> 7 días gratis · sin tarjeta
            </div>
            <div className="space-y-2">
              <h1 className="max-w-xl font-display text-4xl font-bold leading-[1.02] sm:text-6xl">
                Solicita una demo de software para restaurantes.
              </h1>
              <p className="max-w-lg text-base leading-relaxed text-ink/70 sm:text-lg">
                Cuéntanos sobre tu restaurante, café o bar. El equipo de BJresto revisará tu
                solicitud y te confirmará por WhatsApp la entrega de tus accesos para probar 7 días
                sin compromiso.
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
              {[
                {
                  icon: ClipboardCheck,
                  title: "Solicitud revisada",
                  text: "No creamos nada hasta que el equipo confirme que la demo es para ti.",
                },
                {
                  icon: MessageCircle,
                  title: "Confirmación por WhatsApp",
                  text: "Te avisamos por tu WhatsApp y te entregamos una credencial segura.",
                },
                {
                  icon: UtensilsCrossed,
                  title: "7 días para operar",
                  text: "Prueba carta, mesas y operación con una configuración inicial lista.",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="flex gap-2 rounded-xl border-2 border-ink bg-card p-2.5 shadow-[2px_2px_0_0_var(--color-ink)] transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_0_var(--color-ink)]"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg border-2 border-ink bg-lime/50">
                    <item.icon className="size-4" aria-hidden />
                  </span>
                  <span>
                    <strong className="block font-display text-sm">{item.title}</strong>
                    <span className="block text-xs text-ink/60">{item.text}</span>
                  </span>
                </div>
              ))}
            </div>
            <p className="flex items-start gap-2 text-xs text-ink/55">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> Tus datos se usan sólo
              para revisar tu solicitud, contactarte y preparar la demo si la confirmamos.
            </p>
            <details className="group rounded-2xl border-2 border-ink/15 bg-card/50 p-3" open>
              <summary className="cursor-pointer list-none select-none">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/50">
                  Todo lo esencial, en un solo lugar
                </p>
                <h2
                  id="modulos-demo"
                  className="mt-1 font-display text-xl font-bold transition-colors group-hover:text-coral"
                >
                  Más control para tu operación diaria.{" "}
                  <span className="text-sm text-ink/45">⌄</span>
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink/65">
                  Carta, mesas, cocina, caja e inventario en una sola operación coordinada.
                </p>
              </summary>
              <div className="mt-3 space-y-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  {[
                    {
                      icon: QrCode,
                      title: "Carta digital y QR",
                      text: "Actualiza precios, fotos y disponibilidad.",
                    },
                    {
                      icon: UtensilsCrossed,
                      title: "Mesas y pedidos",
                      text: "Salón, comandas y seguimiento en vivo.",
                    },
                    {
                      icon: ChefHat,
                      title: "Cocina y barra",
                      text: "Cada pedido llega a la estación correcta.",
                    },
                    {
                      icon: ReceiptText,
                      title: "Caja y pagos",
                      text: "Propinas, descuentos y pagos mixtos.",
                    },
                    {
                      icon: Boxes,
                      title: "Inventario",
                      text: "Ordena mejor tus insumos y productos.",
                    },
                    {
                      icon: Users,
                      title: "Roles del equipo",
                      text: "Accesos para garzones, cocina y encargados.",
                    },
                    {
                      icon: BarChart3,
                      title: "Reportes",
                      text: "Mira ventas y operación para decidir mejor.",
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="flex gap-2 rounded-2xl border-2 border-ink/15 bg-card/70 p-3 transition-[transform,background-color,border-color] duration-200 hover:-translate-y-0.5 hover:border-ink/35 hover:bg-card"
                    >
                      <item.icon className="mt-0.5 size-4 shrink-0 text-coral" aria-hidden />
                      <span>
                        <strong className="block text-xs font-bold">{item.title}</strong>
                        <span className="mt-0.5 block text-[11px] leading-snug text-ink/55">
                          {item.text}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border-2 border-ink bg-butter/70 p-4 shadow-[3px_3px_0_0_var(--color-ink)]">
                  <div className="flex items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl border-2 border-ink bg-card">
                      <Sparkles className="size-4" aria-hidden />
                    </span>
                    <div>
                      <h3 className="font-display text-base font-bold">
                        Precio justo para tu tamaño
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-ink/70">
                        Parte con 7 días gratis y recibe una propuesta clara según tus sucursales y
                        equipo. Sin tarjeta, sin permanencia y sin cobros sorpresa.
                      </p>
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl border-2 border-ink bg-lila/35 p-4">
                  <div className="flex items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl border-2 border-ink bg-card">
                      <Sparkles className="size-4" aria-hidden />
                    </span>
                    <div>
                      <h3 className="font-display text-base font-bold">
                        Tu carta también lleva tu identidad
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-ink/70">
                        Cargamos tu perfil de branding en la carta: logo, colores, tipografías y
                        textos. Todo se puede modificar conversando directamente con el equipo de
                        desarrollo, que está abierto a tus recomendaciones y feedback.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </details>
          </section>

          <form
            onSubmit={onSubmit}
            className="order-1 rounded-3xl border-2 border-ink bg-card p-4 shadow-[5px_5px_0_0_var(--color-ink)] motion-safe:animate-[bj-fade-up_500ms_ease-out_both] sm:p-6 lg:order-2"
          >
            <div className="mb-4 flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-lila/60">
                <Sparkles className="size-5" aria-hidden />
              </span>
              <div>
                <h2 className="font-display text-2xl font-bold">Solicita tu demo</h2>
                <p className="mt-1 text-xs text-ink/60">
                  Nos demoramos menos de un minuto. Te confirmaremos por WhatsApp.
                </p>
              </div>
            </div>

            <a
              href="https://wa.me/56941228089?text=Hola%2C%20quiero%20informaci%C3%B3n%20sobre%20la%20demo%20de%20BJresto."
              target="_blank"
              rel="noreferrer"
              className="mb-4 flex items-center justify-between gap-3 rounded-xl border-2 border-ink bg-lime/55 px-3 py-2 text-xs font-bold transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-lime hover:shadow-[2px_2px_0_0_var(--color-ink)]"
            >
              <span className="flex min-w-0 items-center gap-2">
                <MessageCircle className="size-4 shrink-0" aria-hidden />
                <span className="truncate">¿Prefieres hablar ahora?</span>
              </span>
              <span className="shrink-0 underline underline-offset-2">WhatsApp →</span>
            </a>
            <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl border-2 border-ink/15 bg-canvas p-2 text-[11px] text-ink/70 sm:grid-cols-4">
              {[
                [QrCode, "Carta QR"],
                [UtensilsCrossed, "Pedidos"],
                [ChefHat, "Cocina"],
                [ReceiptText, "Caja"],
              ].map(([Icon, text]) => {
                const FeatureIcon = Icon as typeof QrCode;
                return (
                  <span
                    key={text as string}
                    className="flex items-center gap-1.5 rounded-lg bg-card px-2 py-1.5 font-semibold"
                  >
                    <FeatureIcon className="size-3.5 shrink-0 text-coral" aria-hidden />
                    {text as string}
                  </span>
                );
              })}
              <span className="col-span-2 rounded-lg bg-butter/60 px-2 py-1.5 font-semibold sm:col-span-4">
                7 días gratis · sin tarjeta · branding editable
              </span>
            </div>

            <div className="mb-6 grid grid-cols-3 gap-2" aria-label="Progreso de la solicitud">
              {["Tus datos", "Tu negocio", "Confirmar"].map((titulo, index) => {
                const numero = index + 1;
                return (
                  <div
                    key={titulo}
                    className={`space-y-1 ${numero <= step ? "text-ink" : "text-ink/35"}`}
                  >
                    <div
                      className={`h-2 rounded-full border-2 border-ink ${numero <= step ? "bg-lime" : "bg-canvas"}`}
                    />
                    <p className="text-[10px] font-bold uppercase tracking-wide">
                      {numero}. {titulo}
                    </p>
                  </div>
                );
              })}
            </div>

            {step === 1 && (
              <section aria-labelledby="demo-paso-1" className="space-y-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/50">
                    Paso 1 de 3
                  </p>
                  <h3 id="demo-paso-1" className="mt-1 font-display text-xl font-bold">
                    ¿Cómo te contactamos?
                  </h3>
                  <p className="mt-1 text-sm text-ink/60">
                    Usaremos estos datos sólo para revisar y confirmar tu prueba.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label>
                    <span className={label}>Tu nombre *</span>
                    <input
                      className={field}
                      required
                      value={form.nombre}
                      onChange={(e) => set("nombre", e.target.value)}
                      placeholder="Ej. Camila González"
                      autoComplete="name"
                      disabled={busy}
                    />
                  </label>
                  <label>
                    <span className={label}>Correo *</span>
                    <input
                      className={field}
                      required
                      type="email"
                      value={form.email}
                      onChange={(e) => set("email", e.target.value)}
                      placeholder="tu@restaurante.cl"
                      autoComplete="email"
                      disabled={busy}
                    />
                  </label>
                  <label className="sm:col-span-2">
                    <span className={label}>WhatsApp para confirmarte *</span>
                    <input
                      className={field}
                      required
                      type="tel"
                      value={form.telefono}
                      onChange={(e) => set("telefono", e.target.value)}
                      placeholder="+56 9 1234 5678"
                      autoComplete="tel"
                      disabled={busy}
                    />
                  </label>
                </div>
              </section>
            )}

            {step === 2 && (
              <section aria-labelledby="demo-paso-2" className="space-y-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/50">
                    Paso 2 de 3
                  </p>
                  <h3 id="demo-paso-2" className="mt-1 font-display text-xl font-bold">
                    Conozcamos tu negocio
                  </h3>
                  <p className="mt-1 text-sm text-ink/60">
                    Así podemos dejar la demo más cercana a tu operación real.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="sm:col-span-2">
                    <span className={label}>Nombre del restaurante *</span>
                    <input
                      className={field}
                      required
                      value={form.negocio}
                      onChange={(e) => set("negocio", e.target.value)}
                      placeholder="Ej. La Esquina"
                      disabled={busy}
                    />
                  </label>
                  <label>
                    <span className={label}>Tipo de negocio *</span>
                    <select
                      className={field}
                      required
                      value={form.tipoNegocio}
                      onChange={(e) => set("tipoNegocio", e.target.value)}
                      disabled={busy}
                    >
                      <option value="">Selecciona una opción</option>
                      <option value="Restaurante">Restaurante</option>
                      <option value="Cafetería">Cafetería</option>
                      <option value="Bar">Bar</option>
                      <option value="Food truck">Food truck</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </label>
                  <label>
                    <span className={label}>Ciudad o comuna</span>
                    <input
                      className={field}
                      value={form.ciudad}
                      onChange={(e) => set("ciudad", e.target.value)}
                      placeholder="Santiago, Chile"
                      disabled={busy}
                    />
                  </label>
                  <label>
                    <span className={label}>Primera sucursal</span>
                    <input
                      className={field}
                      value={form.sucursal}
                      onChange={(e) => set("sucursal", e.target.value)}
                      placeholder="Casa matriz"
                      disabled={busy}
                    />
                  </label>
                </div>
              </section>
            )}

            {step === 3 && (
              <section aria-labelledby="demo-paso-3" className="space-y-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/50">
                    Paso 3 de 3
                  </p>
                  <h3 id="demo-paso-3" className="mt-1 font-display text-xl font-bold">
                    ¿Qué quieres probar?
                  </h3>
                  <p className="mt-1 text-sm text-ink/60">
                    Último paso. Enviaremos tu solicitud al equipo de BJresto.
                  </p>
                </div>
                <label>
                  <span className={label}>Cuéntanos qué necesitas</span>
                  <textarea
                    className={`${field} min-h-32 resize-y`}
                    value={form.mensaje}
                    onChange={(e) => set("mensaje", e.target.value)}
                    placeholder="Ej. Quiero ordenar la cocina y controlar mesas…"
                    disabled={busy}
                  />
                </label>
                <label className="flex items-start gap-2 text-xs text-ink/65">
                  <input
                    type="checkbox"
                    required
                    checked={form.aceptaPrivacidad}
                    onChange={(e) => set("aceptaPrivacidad", e.target.checked)}
                    className="mt-0.5 size-4 accent-coral"
                    disabled={busy}
                  />
                  <span>
                    Acepto que BJresto use estos datos para revisar mi solicitud, contactarme y
                    preparar mi demo si se confirma. *
                  </span>
                </label>
              </section>
            )}

            <label aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <span>Empresa</span>
              <input
                tabIndex={-1}
                autoComplete="off"
                value={form.honeypot}
                onChange={(e) => set("honeypot", e.target.value)}
              />
            </label>

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-xl border-2 border-ink bg-coral/20 px-3 py-2 text-xs font-semibold"
              >
                {error}
              </p>
            )}

            <div className="mt-6 flex flex-wrap justify-between gap-2">
              {step > 1 ? (
                <button
                  type="button"
                  className="rounded-xl border-2 border-ink bg-canvas px-4 py-3 text-sm font-semibold"
                  onClick={() => {
                    setError("");
                    setStep((actual) => actual - 1);
                  }}
                  disabled={busy}
                >
                  Atrás
                </button>
              ) : (
                <span />
              )}
              {step < 3 ? (
                <button type="button" className={button} onClick={avanzar} disabled={busy}>
                  Continuar <ArrowRight className="size-4" aria-hidden />
                </button>
              ) : (
                <button type="submit" className={button} disabled={busy}>
                  {busy ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <Sparkles className="size-4" aria-hidden />
                  )}
                  {busy ? "Enviando solicitud…" : "Solicitar mi demo de 7 días"}
                </button>
              )}
            </div>
            <p className="mt-3 text-center text-[11px] text-ink/50">
              Después de enviarla, el equipo te confirma por WhatsApp antes de activar la prueba.
            </p>
          </form>
        </div>
      )}
      <footer className="relative mx-auto max-w-6xl border-t-2 border-ink/10 px-5 py-10 text-xs text-ink/60 sm:px-8">
        <div className="grid gap-8 md:grid-cols-[1fr_auto] md:items-start">
          <div>
            <p className="flex items-center gap-2 font-display text-sm font-bold text-ink">
              <Store className="size-4" aria-hidden /> BJresto
            </p>
            <p className="mt-2 max-w-sm leading-relaxed">
              Operación simple para restaurantes, cafés y bares. Un producto de BJ Servicios
              Informáticos SpA.
            </p>
          </div>
          <nav
            className="grid gap-2 font-semibold sm:grid-cols-2 sm:gap-x-8"
            aria-label="Información del sitio"
          >
            <Link to="/privacidad" className="hover:text-ink">
              Privacidad
            </Link>
            <Link to="/terminos" className="hover:text-ink">
              Términos
            </Link>
            <Link to="/agradecimientos" className="hover:text-ink">
              Agradecimientos
            </Link>
            <Link to="/trabaja-con-nosotros" className="hover:text-ink">
              Trabaja con nosotros
            </Link>
            <Link to="/contacto" className="hover:text-ink">
              Contacto
            </Link>
            <a href="mailto:contacto@informaticabj.app" className="hover:text-ink">
              contacto@informaticabj.app
            </a>
            <a href="mailto:ventas@informaticabj.app" className="hover:text-ink">
              ventas@informaticabj.app
            </a>
          </nav>
        </div>
      </footer>
    </main>
  );
}

function SuccessView({ solicitud }: { solicitud: DemoSolicitudRecibida }) {
  return (
    <section className="relative mx-auto max-w-3xl px-5 pb-16 pt-10 sm:px-8 sm:pt-16">
      <div className="rounded-3xl border-2 border-ink bg-card p-6 shadow-[7px_7px_0_0_var(--color-ink)] sm:p-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-lime shadow-[3px_3px_0_0_var(--color-ink)]">
            <Check className="size-7" strokeWidth={3} aria-hidden />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/55">
              Solicitud recibida
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
              ¡Gracias, {solicitud.nombre}!
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink/70">
              Recibimos la solicitud de demo para <strong>{solicitud.negocio}</strong>. Aún no has
              creado una cuenta ni se ha activado la prueba: primero la confirma el equipo de
              BJresto.
            </p>
          </div>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {[
            ["1", "Revisamos", "Validamos los datos de tu local."],
            ["2", "Preparamos", "Configuramos tu demo de 7 días."],
            ["3", "Confirmamos", "Te enviamos accesos por WhatsApp."],
          ].map(([paso, titulo, texto]) => (
            <div key={paso} className="rounded-2xl border-2 border-ink bg-canvas p-3">
              <span className="grid size-6 place-items-center rounded-full border-2 border-ink bg-butter text-xs font-bold">
                {paso}
              </span>
              <p className="mt-2 font-display text-sm font-bold">{titulo}</p>
              <p className="mt-1 text-xs text-ink/60">{texto}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-2xl border-2 border-ink bg-butter/45 p-4">
          <p className="flex items-center gap-2 font-display font-bold">
            <MessageCircle className="size-4" aria-hidden /> Te confirmaremos por WhatsApp
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink/65">
            Recibirás una credencial temporal para entrar a tu restaurante y probar BJresto durante
            7 días sin compromiso. Para crear accesos de garzones, cocina, caja o encargados, sólo
            responde a ese mismo WhatsApp.
          </p>
        </div>

        <div className="mt-8">
          <WhatsAppTarjeta
            titulo="¿Quieres adelantar alguna duda?"
            texto="Escríbenos por WhatsApp. Así el equipo puede orientar mejor la preparación de tu demo."
            mensaje={`Hola, acabo de solicitar una demo de BJresto para ${solicitud.negocio}.`}
            cta="Hablar con el equipo"
          />
        </div>
      </div>
    </section>
  );
}
