import { useEffect, useState, type ReactNode } from "react";

const COOKING_MESSAGES = [
  "Poniendo la olla al fuego…",
  "Sacando los platos del horno…",
  "Cuadrando la caja del turno…",
  "Ordenando las mesas del salón…",
  "Puliendo las copas de la barra…",
  "Anotando la comanda en la libreta…",
  "Sirviendo con cariño…",
];

/** Barra de progreso indeterminada (transiciones fluidas). */
export function LoadingBar({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div className="h-1.5 w-full overflow-hidden bg-ink/10">
      <div className="h-full w-1/3 animate-[loading-slide_1.1s_ease-in-out_infinite] rounded-full bg-coral" />
    </div>
  );
}

/** Loader entretenido a pantalla completa mientras carga la base de datos. */
export function CookingLoader({ label }: { label?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((n) => n + 1), 1800);
    return () => clearInterval(id);
  }, []);
  const message = COOKING_MESSAGES[i % COOKING_MESSAGES.length];
  return (
    <div className="grid min-h-[60vh] flex-1 place-items-center bg-canvas px-6 text-center text-ink">
      <div className="w-full max-w-xs space-y-4">
        <div className="mx-auto grid size-16 animate-bounce place-items-center rounded-2xl border-2 border-ink bg-butter font-display text-3xl">
          🍳
        </div>
        <p className="font-display text-lg font-semibold">{label ?? "El sistema está cocinando"}</p>
        <p className="min-h-10 text-sm text-ink/60">{message}</p>
        <div className="h-2.5 w-full overflow-hidden rounded-full border-2 border-ink bg-card">
          <div className="h-full w-1/3 animate-[loading-slide_1.1s_ease-in-out_infinite] bg-lime" />
        </div>
      </div>
    </div>
  );
}

/** Esqueleto de una sección del panel mientras se descarga su código. */
export function TabSkeleton() {
  return (
    <div className="space-y-3 p-3 sm:p-6" aria-label="Cargando sección" role="status">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-ink/10" />
      <div className="h-24 animate-pulse rounded-xl bg-ink/10" />
      <div className="h-24 animate-pulse rounded-xl bg-ink/5" />
    </div>
  );
}

/** Capa translúcida sobre una sección que se está sincronizando. */
export function SyncOverlay({ active, text }: { active: boolean; text?: string }) {
  if (!active) return null;
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 grid place-items-center bg-canvas/70 backdrop-blur-[2px]">
      <div className="rounded-xl border-2 border-ink bg-card px-4 py-2 text-sm font-semibold shadow-sm">
        <span className="mr-2 inline-block size-2 animate-ping rounded-full bg-coral align-middle" />
        {text ?? "Guardando…"}
      </div>
    </div>
  );
}

/** Overlay breve al cambiar de módulo; usa la identidad de la sucursal activa. */
export function RestaurantTransitionLoader({
  active,
  localName,
  logoUrl,
  label,
}: {
  active: boolean;
  localName: string;
  logoUrl: string | null;
  label: string;
}) {
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  if (!active) return null;

  const monogram =
    localName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join("") || "BR";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-busy="true"
      aria-label={`Cargando ${label} en ${localName}`}
      className="pointer-events-none fixed inset-0 z-[120] grid place-items-center bg-canvas/85 px-4 text-ink backdrop-blur-sm"
    >
      <div className="w-full max-w-xs space-y-4 rounded-2xl border-2 border-ink bg-card p-5 text-center shadow-sm">
        <div className="mx-auto grid size-20 place-items-center overflow-hidden rounded-xl border-2 border-ink bg-canvas">
          {logoUrl && failedLogo !== logoUrl ? (
            <img
              src={logoUrl}
              alt={`Logo de ${localName}`}
              onError={() => setFailedLogo(logoUrl)}
              className="size-full object-contain p-1"
            />
          ) : (
            <span aria-hidden="true" className="font-display text-2xl font-bold">
              {monogram}
            </span>
          )}
        </div>
        <div className="space-y-1">
          <p className="font-display text-lg font-bold">{label}</p>
          <p className="truncate text-sm text-ink/65">{localName}</p>
        </div>
        <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10">
          <div className="h-full w-1/3 bg-coral motion-safe:animate-[loading-slide_1.1s_ease-in-out_infinite] motion-reduce:w-1/2" />
        </div>
      </div>
    </div>
  );
}

/**
 * Botón con estado ocupado: evita el sobre-click y avisa que el sistema
 * está trabajando.
 */
export function BusyButton({
  onClick,
  children,
  busyLabel = "Procesando…",
  className = "",
  disabled,
  type = "button",
  ...props
}: {
  onClick?: () => Promise<unknown> | unknown;
  children: ReactNode;
  busyLabel?: string;
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit";
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type={type}
      disabled={busy || disabled}
      aria-busy={busy}
      onClick={() => {
        if (busy) return;
        setBusy(true);
        void Promise.resolve(onClick?.()).finally(() => setBusy(false));
      }}
      className={`relative disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      {...props}
    >
      {busy ? (
        <span className="inline-flex items-center gap-2">
          <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
          {busyLabel}
        </span>
      ) : (
        children
      )}
    </button>
  );
}
