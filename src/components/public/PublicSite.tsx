import { ArrowRight, Cookie, ExternalLink, Store, X } from "lucide-react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BJRESTO_SAAS_ISOTIPO_SIZE, BJRESTO_SAAS_ISOTIPO_URL } from "@/components/brand-assets";

const CONSENT_KEY = "bjresto-cookie-consent";

type Consent = "accepted" | "essential" | null;

function readConsent(): Consent {
  if (typeof window === "undefined") return null;
  const value = window.localStorage.getItem(CONSENT_KEY);
  return value === "accepted" || value === "essential" ? value : null;
}

export function CookieConsent() {
  const [consent, setConsent] = useState<Consent>(readConsent);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const dragging = useRef(false);
  const offset = useRef({ x: 0, y: 0 });
  const visible = consent === null;

  if (!visible) return null;

  const save = (value: Exclude<Consent, null>) => {
    window.localStorage.setItem(CONSENT_KEY, value);
    setConsent(value);
    window.dispatchEvent(new CustomEvent("bjresto-cookie-consent-changed", { detail: value }));
  };

  const startDrag = (clientX: number, clientY: number) => {
    dragging.current = true;
    offset.current = { x: clientX - pos.x, y: clientY - pos.y };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    startDrag(e.clientX, e.clientY);
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    e.preventDefault();
    setPos({ x: e.clientX - offset.current.x, y: e.clientY - offset.current.y });
  };

  const onPointerUp = () => {
    dragging.current = false;
  };

  const onTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    startDrag(touch.clientX, touch.clientY);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!dragging.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    setPos({ x: touch.clientX - offset.current.x, y: touch.clientY - offset.current.y });
  };

  const style: React.CSSProperties = {
    translate: `${pos.x}px ${pos.y}px`,
    touchAction: "none",
  };

  return (
    <aside
      aria-label="Preferencias de cookies"
      className="fixed right-3 bottom-3 z-50"
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onPointerUp}
    >
      {open ? (
        <div className="w-56 rounded-lg border-2 border-ink bg-card p-2 shadow-[2px_2px_0_0_var(--color-ink)]">
          <div className="flex items-start gap-2">
            <span className="grid size-6 shrink-0 place-items-center rounded-md border-2 border-ink bg-butter">
              <Cookie className="size-3" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <h2 className="font-display text-[11px] font-bold">Cookies y analítica</h2>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="grid size-5 place-items-center rounded border-2 border-ink bg-canvas"
                  aria-label="Cerrar"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </div>
              <p className="mt-0.5 text-[10px] leading-snug text-ink/65">
                Esenciales y analítica opcional.
                <Link to="/privacidad" className="ml-1 font-semibold underline underline-offset-2">
                  Privacidad
                </Link>
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => save("accepted")}
                  className="inline-flex items-center gap-1 rounded-md border-2 border-ink bg-lime px-2 py-1 text-[10px] font-bold"
                >
                  Aceptar <ArrowRight className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => save("essential")}
                  className="rounded-md border-2 border-ink bg-canvas px-2 py-1 text-[10px] font-semibold"
                >
                  Sólo esenciales
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Gestionar cookies"
          className="grid size-10 place-items-center rounded-full border-2 border-ink bg-butter shadow-[2px_2px_0_0_var(--color-ink)] transition-transform active:scale-95"
        >
          <Cookie className="size-5" aria-hidden />
        </button>
      )}
    </aside>
  );
}

export function PublicAnalytics() {
  const [consent, setConsent] = useState<Consent>(readConsent);
  const router = useRouterState({ select: (state) => state.location.pathname });
  const source = import.meta.env["VITE_ANALYTICS_SRC"] as string | undefined;
  const domain = import.meta.env["VITE_ANALYTICS_DOMAIN"] as string | undefined;

  useEffect(() => {
    const update = () => setConsent(readConsent());
    window.addEventListener("bjresto-cookie-consent-changed", update);
    return () => window.removeEventListener("bjresto-cookie-consent-changed", update);
  }, []);

  useEffect(() => {
    if (consent !== "accepted" || !source || !domain) return;
    if (document.querySelector("script[data-bjresto-analytics]")) return;
    const script = document.createElement("script");
    script.defer = true;
    script.src = source;
    script.dataset["domain"] = domain;
    script.dataset["bjrestoAnalytics"] = "true";
    document.head.appendChild(script);
    return () => script.remove();
  }, [consent, source, domain]);

  useEffect(() => {
    if (consent !== "accepted" || !source || !domain) return;
    const win = window as Window & { plausible?: (event: string, options?: unknown) => void };
    win.plausible?.("pageview", { props: { path: router } });
  }, [consent, domain, router, source]);

  return null;
}

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b-2 border-ink/10 bg-card/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            to="/presentacion"
            className="flex min-w-0 items-center gap-2"
            aria-label="BJresto, inicio"
          >
            <img
              src={BJRESTO_SAAS_ISOTIPO_URL}
              {...BJRESTO_SAAS_ISOTIPO_SIZE}
              decoding="async"
              fetchPriority="high"
              alt=""
              aria-hidden="true"
              className="size-9 shrink-0 rounded-xl border-2 border-ink bg-card object-contain shadow-[2px_2px_0_0_var(--color-ink)]"
            />
            <span className="truncate font-display font-bold">BJresto</span>
          </Link>
          <nav className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs font-semibold sm:gap-4 sm:text-sm">
            <Link to="/carta" className="underline-offset-2 hover:underline">
              Ver carta
            </Link>
            <Link to="/demo" className="underline-offset-2 hover:underline">
              Probar 7 días
            </Link>
            <Link
              to="/auth"
              className="rounded-xl border-2 border-ink bg-lime px-3 py-1.5 shadow-[2px_2px_0_0_var(--color-ink)]"
            >
              Ingresar
            </Link>
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="border-t-2 border-ink/10 bg-card">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs text-ink/60 sm:px-6 md:flex-row md:items-center md:justify-between">
          <p className="flex items-center gap-2">
            <Store className="size-4" aria-hidden /> BJresto · operación simple para restaurantes.
          </p>
          <nav className="flex flex-wrap gap-x-4 gap-y-2 font-semibold">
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
            <a
              href="mailto:hola@bjresto.cl"
              className="inline-flex items-center gap-1 hover:text-ink"
            >
              Contacto <ExternalLink className="size-3" aria-hidden />
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function PublicPage({ children }: { children: ReactNode }) {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-16">{children}</div>
    </PublicLayout>
  );
}
