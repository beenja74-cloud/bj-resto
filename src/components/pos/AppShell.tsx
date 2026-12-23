import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ChefHat,
  ClipboardList,
  Coins,
  Gift,
  Grid3x3,
  HandCoins,
  LayoutGrid,
  LineChart,
  Package,
  Printer,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { usePosSync } from "@/platform/sync/pos-sync";
import { useAdministracion } from "@/modules/administracion/store";
import { useGarzonaje } from "@/modules/garzonaje/store";
import { useAuth } from "@/lib/auth-context";
import { ROLE_LABEL, VIEWS, canView, esJefe, explicarBloqueo, type ViewKey } from "@/lib/access";
import { applyOrder, useNavOrder } from "@/lib/nav-order";
import { CookingLoader, RestaurantTransitionLoader } from "@/components/pos/Loaders";
import { ThemeToggle } from "@/components/pos/ThemeToggle";
import { useSaasAdmin } from "@/hooks/use-saas-admin";
import { SkinPicker } from "@/components/pos/SkinPicker";
import { LogoServicio } from "@/components/pos/LogoServicio";
import { OfflineBar } from "@/components/pos/OfflineBar";
import { ViewErrorBoundary } from "@/components/pos/ViewErrorBoundary";
import { SaasGate } from "@/components/pos/SaasGate";
import { SuperAdminBar } from "@/components/pos/SuperAdminBar";
import { greeting } from "@/lib/pos-data";
import { notifyOnce } from "@/lib/alerts";
import { useSucursalEnLaUrl } from "@/lib/sucursal-url";
import { SessionControls } from "@/components/pos/SessionControls";
import { entryUrl } from "@/lib/entry-routing";
import { sucursalActiva, sucursalSlug } from "@/lib/sucursal";
import { useCartaTheme } from "@/lib/carta-theme";

/**
 * Un icono por sección. Se dibujan con `currentColor`, así siguen el tema
 * (claro/oscuro y skins) y se ven bien cuando la sección queda activa.
 */
const icons: Record<ViewKey, LucideIcon> = {
  mesas: LayoutGrid,
  caja: Wallet,
  caja_propia: Wallet,
  cocina: ChefHat,
  inventario: Package,
  inventario_ver: Package,
  menu: ClipboardList,
  carta: BookOpen,
  propinas: HandCoins,
  premios: Gift,
  cortes: Coins,
  dashboard: BarChart3,
  finanzas_sucursal: LineChart,
  impresoras: Printer,
  logs: ScrollText,
};

function ViewIcon({ view, className }: { view: ViewKey; className?: string }) {
  const Icon = icons[view] ?? Grid3x3;
  return <Icon className={className} aria-hidden />;
}

function Clock() {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const tick = () =>
      setNow(
        new Date().toLocaleString("es-CL", {
          weekday: "long",
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    tick();
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="hidden shrink-0 rounded-lg border-2 border-ink bg-lime/30 px-2.5 py-1 text-xs font-semibold capitalize sm:inline-block">
      {now ?? "—"}
    </span>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-canvas px-6 text-center text-ink">
      <div className="max-w-sm space-y-3">{children}</div>
    </div>
  );
}

/**
 * Saludo cordial al colaborador, una sola vez al día.
 *
 * Antes aparecía en cada pantalla y en cada refresco; ahora queda anotado en el
 * equipo y no vuelve a molestar hasta el día siguiente.
 */
function ShiftGreeting({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const { hello, wish } = greeting(name);

  useEffect(() => {
    if (!notifyOnce(`saludo:${id}`, () => setOpen(true))) return;
    const timer = setTimeout(() => setOpen(false), 8000);
    return () => clearTimeout(timer);
  }, [id]);

  if (!open) return null;
  return (
    <div className="flex items-start gap-3 border-b-2 border-ink bg-butter/40 px-3 py-2.5 sm:px-6">
      <span className="text-lg">👋</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{hello}</p>
        <p className="text-[11px] text-ink/60">{wish}</p>
      </div>
      <button
        onClick={() => setOpen(false)}
        className="shrink-0 rounded-lg border-2 border-ink bg-card px-2 py-0.5 text-[11px] font-semibold"
      >
        Gracias
      </button>
    </div>
  );
}

export function AppShell({
  title,
  view,
  backTo,
  children,
}: {
  title: string;
  view?: ViewKey;
  backTo?: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const cartaTheme = useCartaTheme();
  // El local abierto queda escrito en la dirección: nada se cruza entre locales.
  useSucursalEnLaUrl();
  const [local, setLocal] = useState<string | null>(null);
  useEffect(() => {
    setLocal(sucursalActiva()?.nombre ?? null);
  }, []);
  const tables = useGarzonaje((s) => s.tables);
  const loadPos = usePosSync((s) => s.load);
  const posLoaded = usePosSync((s) => s.loaded);
  const posLoading = usePosSync((s) => s.loading);
  const subscribeLive = usePosSync((s) => s.subscribeLive);

  const { session, loading } = useAuth();
  const liveCleanup = useRef<(() => void) | null>(null);
  // El botón de tema es una herramienta del equipo de desarrollo: los locales
  // no lo ven (su carta y su app usan el estilo que les dejamos configurado).
  const esEquipoDev = useSaasAdmin();
  const [publicCartaHref, setPublicCartaHref] = useState<string | null>(null);
  useEffect(() => {
    const activa = sucursalActiva();
    setPublicCartaHref(activa?.slug ? `/carta/${encodeURIComponent(activa.slug)}` : null);
  }, []);
  const setActor = useAdministracion((s) => s.setActor);
  const ocupadas = tables.filter((t) => t.status !== "libre").length;
  const porPagar = tables.filter((t) => t.status === "por_pagar").length;

  useEffect(() => {
    if (!loading && !session) {
      const returnTo = window.location.pathname;
      void navigate({ to: entryUrl("/entrar", sucursalSlug(), returnTo), replace: true });
    }
  }, [loading, session, navigate]);

  // El store necesita saber quién opera para marcar mesas, pedidos y cobros.
  useEffect(() => {
    setActor(session ? { id: session.id, name: session.name, kind: session.kind } : null);
  }, [session, setActor]);

  useEffect(() => {
    if (session && !posLoaded && !posLoading) void loadPos();
  }, [session, posLoaded, posLoading, loadPos]);

  // Sincronía en vivo garzón ↔ cocina ↔ caja mientras el turno está abierto.
  useEffect(() => {
    if (!session) return;
    liveCleanup.current = subscribeLive();
    return () => {
      liveCleanup.current?.();
      liveCleanup.current = null;
    };
  }, [session, subscribeLive]);

  const pauseLive = () => {
    liveCleanup.current?.();
    liveCleanup.current = null;
    return () => {
      liveCleanup.current = subscribeLive();
    };
  };

  // Orden de módulos arrastrable, guardado por usuario en este navegador.
  const { order, move, reset } = useNavOrder(session?.id ?? null);
  const [dragKey, setDragKey] = useState<string | null>(null);

  // Respuesta visual inmediata al clic: el módulo elegido se marca al instante
  // y la barra superior muestra que la sección viene en camino.
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isNavigating = useRouterState({ select: (s) => s.status === "pending" });
  // Apariencia y tema sólo se ajustan desde el panel del equipo.
  const esPanelEquipo = pathname.startsWith("/equipo");
  const [navTarget, setNavTarget] = useState<string | null>(null);
  useEffect(() => {
    if (!isNavigating) setNavTarget(null);
  }, [isNavigating, pathname]);

  /** Marca el destino al instante e ignora clics repetidos sobre el mismo. */
  const navProps = (to: string) => ({
    onClick: (e: { preventDefault: () => void }) => {
      if (to === pathname || to === navTarget) {
        e.preventDefault();
        return;
      }
      setNavTarget(to);
    },
    "data-pending": navTarget === to ? "true" : undefined,
  });

  const navBusy = isNavigating || Boolean(navTarget);
  const branchDisplayName = session?.sucursalNombre ?? local ?? (cartaTheme.title || "Tu sucursal");
  const transitionLabel = navTarget
    ? (VIEWS.find((candidate) => candidate.to === navTarget)?.label ??
      (navTarget.startsWith("/admin") ? "Administración" : "La sección elegida"))
    : "Cambiando de vista";

  if (loading) return <CookingLoader label="Abriendo tu turno" />;
  if (!session) return <Centered>Preparando tu acceso…</Centered>;

  // La vista de caja también acepta el permiso limitado "cobrar mis mesas",
  // y el inventario acepta el permiso de sólo lectura (cocina).
  const viewAllowed =
    !view ||
    canView(session, view) ||
    (view === "caja" && canView(session, "caja_propia")) ||
    (view === "inventario" && canView(session, "inventario_ver"));

  const bloqueo = view ? explicarBloqueo(session, view) : null;

  if (!viewAllowed && bloqueo) {
    return (
      <Centered>
        <p className="font-display text-xl font-semibold">{bloqueo.titulo}</p>
        <p className="text-sm text-ink/60">{bloqueo.detalle}</p>
        <p className="text-sm font-semibold text-ink/70">{bloqueo.pedirA}</p>
        <SessionControls onLeaving={pauseLive} />
      </Centered>
    );
  }

  const allowed = VIEWS.filter((v) => canView(session, v.key))
    // "Cobrar mis mesas" es la versión limitada de caja: no se muestran ambas.
    .filter((v) => !(v.key === "caja_propia" && canView(session, "caja")))
    // Igual con "Inventario (solo ver)" frente al inventario completo.
    .filter((v) => !(v.key === "inventario_ver" && canView(session, "inventario")));

  const allowedOrdered = applyOrder(allowed, order);
  const orderedKeys = allowedOrdered.map((v) => v.key);
  const customOrder = order.length > 0;

  /** Props de arrastre para reordenar un módulo del menú. */
  const dragProps = (key: ViewKey) => ({
    draggable: true,
    onDragStart: () => setDragKey(key),
    onDragEnd: () => setDragKey(null),
    onDragOver: (e: { preventDefault: () => void }) => e.preventDefault(),
    onDrop: (e: { preventDefault: () => void }) => {
      e.preventDefault();
      if (dragKey) move(orderedKeys, dragKey, key);
      setDragKey(null);
    },
    "data-dragging": dragKey === key ? "true" : undefined,
  });

  const initials = session.name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-hidden bg-canvas text-ink">
      <OfflineBar />
      <SuperAdminBar />
      <SaasGate onLeaving={pauseLive} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
        {/* Barra superior móvil */}
        <div className="shrink-0 border-b-2 border-ink bg-card lg:hidden">
          <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
            <LogoServicio className="size-8 rounded-lg text-sm" />
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold leading-tight">BJresto</p>
              <p className="text-[10px] leading-tight text-ink/50">{ROLE_LABEL[session.role]}</p>
              <p className="truncate text-xs font-semibold">{session.sucursalNombre ?? local}</p>
            </div>
            <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5">
              {esPanelEquipo && <SkinPicker className="size-8" />}
              {esPanelEquipo && esEquipoDev && <ThemeToggle className="size-8" />}
              <SessionControls onLeaving={pauseLive} />
            </div>
          </div>
          {navBusy && (
            <div
              className="h-0.5 w-full overflow-hidden bg-ink/10"
              role="status"
              aria-label="Cargando sección"
            >
              <div className="h-full w-1/3 animate-[pulse_0.8s_ease-in-out_infinite] bg-ink" />
            </div>
          )}
          <nav className="flex gap-1.5 overflow-x-auto px-3 pb-2.5">
            {allowedOrdered.map((m) => (
              <Link
                key={m.to}
                to={m.to}
                {...dragProps(m.key)}
                {...navProps(m.to)}
                activeOptions={{ exact: m.to === "/" }}
                className="flex shrink-0 cursor-grab items-center gap-1.5 rounded-lg border-2 border-ink bg-card px-2.5 py-1.5 text-xs font-medium transition-all duration-200 hover:-translate-y-px data-[dragging=true]:opacity-40 data-[pending=true]:bg-ink data-[pending=true]:font-semibold data-[pending=true]:text-canvas data-[status=active]:bg-ink data-[status=active]:font-semibold data-[status=active]:text-canvas"
              >
                <ViewIcon view={m.key} className="size-3.5 shrink-0" />
                <span className="min-w-0 whitespace-nowrap">{m.label}</span>
              </Link>
            ))}
            {customOrder && (
              <button
                onClick={reset}
                className="flex shrink-0 items-center gap-1 rounded-lg border-2 border-ink bg-butter/40 px-2 py-1.5 text-[11px] font-semibold"
              >
                <RotateCcw className="size-3" /> Restablecer orden
              </button>
            )}
            {esJefe(session) && (
              <Link
                to="/admin"
                search={{ tab: "mesas" }}
                {...navProps("/admin")}
                className="flex shrink-0 items-center gap-1.5 rounded-lg border-2 border-ink bg-card px-2.5 py-1.5 text-xs font-medium transition-all duration-200 hover:-translate-y-px data-[pending=true]:bg-ink data-[pending=true]:font-semibold data-[pending=true]:text-canvas data-[status=active]:bg-ink data-[status=active]:font-semibold data-[status=active]:text-canvas"
              >
                <ShieldCheck className="size-3.5 shrink-0" />
                Admin
              </Link>
            )}
          </nav>
        </div>

        <aside className="hidden w-[232px] shrink-0 flex-col overflow-y-auto border-r-2 border-ink bg-card lg:flex">
          <div className="flex items-center gap-3 border-b-2 border-ink px-5 py-5">
            <LogoServicio className="size-10 text-lg" />
            <div>
              <p className="font-display text-base font-semibold">BJresto</p>
              <p className="-mt-0.5 text-[11px] text-ink/50">{ROLE_LABEL[session.role]}</p>
            </div>
          </div>
          <nav className="flex-1 space-y-2 px-3 py-4">
            <div className="mb-1 flex items-center justify-between px-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/40">
                Módulos
              </p>
              {customOrder && (
                <button
                  onClick={reset}
                  title="Restablecer orden"
                  className="flex items-center gap-1 rounded-md border-2 border-ink bg-butter/40 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide"
                >
                  <RotateCcw className="size-2.5" /> Orden
                </button>
              )}
            </div>
            {allowedOrdered.map((m) => (
              <Link
                key={m.to}
                to={m.to}
                {...dragProps(m.key)}
                {...navProps(m.to)}
                activeOptions={{ exact: m.to === "/" }}
                className="flex cursor-grab items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-200 hover:bg-ink/5 data-[dragging=true]:opacity-40 data-[pending=true]:bg-ink data-[pending=true]:font-semibold data-[pending=true]:text-canvas data-[status=active]:bg-ink data-[status=active]:font-semibold data-[status=active]:text-canvas"
              >
                <ViewIcon view={m.key} className="size-4 shrink-0" />
                <span className="min-w-0 break-words">{m.label}</span>
              </Link>
            ))}

            {esJefe(session) && (
              <Link
                to="/admin"
                search={{ tab: "mesas" }}
                {...navProps("/admin")}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-200 hover:bg-ink/5 data-[pending=true]:bg-ink data-[pending=true]:font-semibold data-[pending=true]:text-canvas data-[status=active]:bg-ink data-[status=active]:font-semibold data-[status=active]:text-canvas"
              >
                <ShieldCheck className="size-4 shrink-0" />
                Panel admin
              </Link>
            )}

            {publicCartaHref && (
              <a
                href={publicCartaHref}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-200 hover:bg-ink/5"
              >
                <Grid3x3 className="size-4 shrink-0" aria-hidden />
                Carta de esta sucursal
              </a>
            )}
          </nav>
          <div className="space-y-2 px-3 pb-4">
            <div className="flex items-center gap-3 rounded-xl border-2 border-ink bg-butter/25 p-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-coral text-xs font-bold text-coral-foreground">
                {initials || "??"}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{session.name}</p>
                <p className="text-[11px] text-ink/60">
                  {session.kind === "admin" ? "Sesión con correo" : "Turno con PIN"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {esPanelEquipo && <SkinPicker className="size-9 rounded-xl" />}
              {esPanelEquipo && esEquipoDev && <ThemeToggle className="size-9 rounded-xl" />}
              <SessionControls onLeaving={pauseLive} />
            </div>
          </div>
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <header className="flex h-auto min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b-2 border-ink bg-card px-3 py-2 sm:px-6 lg:h-16 lg:flex-nowrap lg:py-0">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              {backTo && (
                <Link
                  to={backTo}
                  title="Volver atrás"
                  className="flex shrink-0 items-center gap-1 rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold transition-all hover:-translate-y-px hover:bg-ink/5"
                >
                  <ArrowLeft className="size-3.5" />
                  <span className="hidden sm:inline">Atrás</span>
                </Link>
              )}
              <h1 className="min-w-0 truncate font-display text-base font-semibold sm:text-xl">
                {title}
              </h1>
              {posLoading ? (
                <span
                  role="status"
                  aria-label="Sincronizando datos"
                  className="size-4 shrink-0 animate-spin rounded-full border-2 border-ink/20 border-t-ink"
                />
              ) : null}
              <Clock />
              {local ? (
                <span
                  title="Local en el que estás trabajando"
                  className="hidden max-w-[14rem] truncate rounded-lg border-2 border-ink bg-butter/50 px-2.5 py-1 text-xs font-semibold capitalize md:inline-block"
                >
                  {local}
                </span>
              ) : null}
            </div>
            <div className="hidden items-center gap-4 text-xs font-medium sm:flex">
              <span>
                Ocupación{" "}
                <b className="font-display text-base">
                  {ocupadas}/{tables.length}
                </b>
              </span>
              <span className="size-2 animate-pulse rounded-full bg-coral" />
              <span>{porPagar} por pagar</span>
            </div>
          </header>

          <ShiftGreeting id={session.id} name={session.name} />
          {!posLoaded && posLoading ? (
            <CookingLoader label="El sistema está cocinando tu salón" />
          ) : (
            /* key por vista: cada cambio de sección entra con una transición suave */
            <div key={view ?? title} className="route-in flex min-h-0 min-w-0 flex-1 flex-col">
              <ViewErrorBoundary view={view ?? title}>{children}</ViewErrorBoundary>
            </div>
          )}
        </main>
      </div>
      <RestaurantTransitionLoader
        active={navBusy}
        localName={branchDisplayName}
        logoUrl={cartaTheme.logo_url}
        label={transitionLabel}
      />
    </div>
  );
}
