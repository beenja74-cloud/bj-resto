import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Suspense, lazy, useEffect, useState } from "react";
import { AppShell } from "@/components/pos/AppShell";
import { TabSkeleton } from "@/components/pos/Loaders";
import { esJefe } from "@/lib/access";
import { useAuth } from "@/lib/auth-context";
import { entryDestination } from "@/lib/entry-routing";
import { whatsappUrl } from "@/components/soporte/WhatsAppSoporte";
import { MessageCircle } from "lucide-react";

// Cada pestaña se descarga sólo cuando se necesita (y se adelanta al pasar el
// mouse o tocar el botón), así el panel abre sin esperar las 8 secciones.
const loaders = {
  agenda: () => import("@/components/pos/admin/AgendaAdmin"),
  mesas: () => import("@/components/pos/admin/MesasAdmin"),
  branding: () => import("@/components/pos/admin/BrandingAdmin"),
  carta: () => import("@/components/pos/admin/CartaAdmin"),
  autoservicio: () => import("@/components/pos/admin/AutoservicioAdmin"),
  importar: () => import("@/components/pos/admin/CartaImportAdmin"),
  premios: () => import("@/components/pos/PremiosPanel"),
  clientes: () => import("@/components/pos/admin/ClientesAdmin"),
  terminales: () => import("@/components/pos/admin/TerminalesAdmin"),
  emergencia: () => import("@/components/pos/admin/EmergenciaAdmin"),
  personal: () => import("@/components/pos/admin/PersonalAdmin"),
  turnos: () => import("@/components/pos/admin/TurnosAdmin"),
} as const;

const AgendaAdmin = lazy(() => loaders.agenda().then((m) => ({ default: m.AgendaAdmin })));
const MesasAdmin = lazy(() => loaders.mesas().then((m) => ({ default: m.MesasAdmin })));
const BrandingAdmin = lazy(() => loaders.branding().then((m) => ({ default: m.BrandingAdmin })));
const CartaAdmin = lazy(() => loaders.carta().then((m) => ({ default: m.CartaAdmin })));
const AutoservicioAdmin = lazy(() =>
  loaders.autoservicio().then((m) => ({ default: m.AutoservicioAdmin })),
);
const CartaImportAdmin = lazy(() =>
  loaders.importar().then((m) => ({ default: m.CartaImportAdmin })),
);
const PremiosPanel = lazy(() => loaders.premios().then((m) => ({ default: m.PremiosPanel })));
const ClientesAdmin = lazy(() => loaders.clientes().then((m) => ({ default: m.ClientesAdmin })));
const TerminalesAdmin = lazy(() =>
  loaders.terminales().then((m) => ({ default: m.TerminalesAdmin })),
);
const EmergenciaAdmin = lazy(() =>
  loaders.emergencia().then((m) => ({ default: m.EmergenciaAdmin })),
);
const PersonalAdmin = lazy(() => loaders.personal().then((m) => ({ default: m.PersonalAdmin })));
const TurnosAdmin = lazy(() => loaders.turnos().then((m) => ({ default: m.TurnosAdmin })));

export const Route = createFileRoute("/admin")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  // La pestaña abierta vive en la dirección del navegador (?tab=...): así
  // sobrevive a recargas y al botón atrás. Valor desconocido → "mesas".
  // El equipo SaaS administra roles y accesos avanzados; el jefe puede crear
  // garzones desde la pestaña Personal según el límite de su plan.
  validateSearch: (search: Record<string, unknown>): { tab: TabKey } => ({
    tab: TABS.some((t) => t.key === search["tab"]) ? (search["tab"] as TabKey) : "mesas",
  }),
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Panel admin · BJresto" },
      {
        name: "description",
        content: "Configura mesas, carta, autoservicio, premios, clientes y terminales de pago.",
      },
      { property: "og:title", content: "Panel admin · BJresto" },
      {
        property: "og:description",
        content: "Sectores y mesas, carta, premios, clientes y terminales de pago del local.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminPage,
});

const TABS = [
  { key: "agenda", label: "Agenda y reservas" },
  { key: "mesas", label: "Sectores y mesas" },
  { key: "branding", label: "Branding en Impresiones" },
  { key: "carta", label: "Personalizar carta" },
  { key: "autoservicio", label: "Autoservicio" },
  { key: "importar", label: "Importar carta JSON" },
  { key: "premios", label: "Premios de la carta" },
  { key: "clientes", label: "Clientes" },
  { key: "terminales", label: "Terminales de pago" },
  { key: "emergencia", label: "PIN de emergencia" },
  { key: "personal", label: "Personal" },
  { key: "turnos", label: "Turnos" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function AdminPage() {
  const { session } = useAuth();
  const { tab: urlTab } = Route.useSearch();
  const navigate = useNavigate();
  const routeNavigate = useNavigate({ from: Route.fullPath });
  // Pintado optimista: el clic cambia la pestaña al instante y la URL se
  // sincroniza después; si la URL cambia (atrás/adelante), manda ella.
  const [tab, setTab] = useState<TabKey>(urlTab);
  useEffect(() => setTab(urlTab), [urlTab]);
  useEffect(() => {
    if (session && (!esJefe(session) || session.kind !== "admin")) {
      void navigate({ to: entryDestination(session), replace: true });
    }
  }, [session, navigate]);
  const openTab = (key: TabKey) => {
    setTab(key);
    void routeNavigate({ search: { tab: key }, replace: true });
  };
  const isAdmin = esJefe(session) && session?.kind === "admin";
  const puedeGestionarPersonal = esJefe(session);

  return (
    <AppShell title="Panel admin">
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="sticky top-0 z-10 flex gap-2 overflow-x-auto border-b-2 border-ink bg-canvas px-3 py-3 sm:flex-wrap sm:px-6">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => openTab(t.key)}
              onMouseEnter={() => void loaders[t.key]()}
              onTouchStart={() => void loaders[t.key]()}
              className={`min-h-11 shrink-0 rounded-xl border-2 border-ink px-3 py-1.5 text-xs font-semibold transition-[background-color,transform] hover:-translate-y-px hover:bg-butter/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 sm:min-h-0 sm:text-sm ${
                tab === t.key ? "bg-ink text-canvas hover:bg-ink" : "bg-card text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {!isAdmin && !(tab === "personal" && puedeGestionarPersonal) ? (
          <p className="p-8 text-sm text-ink/70">
            Solo un administrador con sesión de correo puede entrar a esta sección.
          </p>
        ) : (
          <Suspense fallback={<TabSkeleton />}>
            <div className="flex flex-wrap items-center gap-3 border-b-2 border-ink/10 bg-butter/25 px-3 py-2.5 text-[11px] text-ink/70 sm:px-6">
              <p className="flex-1">
                Desde «Personal» puedes crear hasta 2 garzones en el plan Básico. Para más cupos o
                accesos avanzados, solicita ayuda por WhatsApp.
              </p>
              <a
                href={whatsappUrl(
                  "Hola, necesito solicitar más garzones o accesos avanzados para mi restaurante.",
                )}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 rounded-lg border-2 border-ink bg-lime px-2.5 py-1.5 text-[11px] font-bold text-lime-foreground transition-transform hover:-translate-y-px"
              >
                <MessageCircle className="mr-1 inline size-3.5" aria-hidden /> Solicitar accesos
              </a>
            </div>
            {tab === "agenda" ? (
              <div className="p-3 sm:p-6">
                <AgendaAdmin />
              </div>
            ) : tab === "mesas" ? (
              <div className="p-3 sm:p-6">
                <MesasAdmin />
              </div>
            ) : tab === "branding" ? (
              <div className="p-3 sm:p-6">
                <BrandingAdmin />
              </div>
            ) : tab === "carta" ? (
              <div className="p-3 sm:p-6">
                <CartaAdmin />
              </div>
            ) : tab === "autoservicio" ? (
              <div className="p-3 sm:p-6">
                <AutoservicioAdmin />
              </div>
            ) : tab === "importar" ? (
              <div className="p-3 sm:p-6">
                <CartaImportAdmin />
              </div>
            ) : tab === "premios" ? (
              <div className="p-3 sm:p-6">
                <PremiosPanel />
              </div>
            ) : tab === "clientes" ? (
              <div className="p-3 sm:p-6">
                <ClientesAdmin />
              </div>
            ) : tab === "terminales" ? (
              <div className="p-3 sm:p-6">
                <TerminalesAdmin />
              </div>
            ) : tab === "personal" ? (
              <div className="p-3 sm:p-6">
                <PersonalAdmin />
              </div>
            ) : tab === "turnos" ? (
              <div className="p-3 sm:p-6">
                <TurnosAdmin />
              </div>
            ) : (
              <div className="p-3 sm:p-6">
                <EmergenciaAdmin />
              </div>
            )}
          </Suspense>
        )}
      </div>
    </AppShell>
  );
}
