/**
 * Enlaces listos para entregar a cada restaurante.
 *
 * Un solo lugar donde el equipo copia, comparte por WhatsApp o muestra el QR
 * de todas las puertas de entrada del local: la carta del cliente, el ingreso
 * del personal con PIN, salón, caja, cocina, la pantalla TV y la del jefe.
 */
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import {
  BookOpen,
  Check,
  ChefHat,
  ClipboardCopy,
  CookingPot,
  Crown,
  Globe2,
  KeyRound,
  Link2,
  Mail,
  QrCode,
  Share2,
  Tv,
  UtensilsCrossed,
  X,
} from "lucide-react";

export interface EnlaceLocal {
  titulo: string;
  detalle: string;
  url: string;
  icono: "landing" | "carta" | "ingreso" | "salon" | "caja" | "cocina" | "tv" | "jefe";
}

const ICONOS = {
  landing: Globe2,
  carta: BookOpen,
  ingreso: KeyRound,
  salon: UtensilsCrossed,
  caja: ClipboardCopy,
  cocina: CookingPot,
  tv: Tv,
  jefe: Crown,
} as const;

/** Colores suaves por puerta, todos dentro de los tonos de la marca. */
const TONOS: Record<EnlaceLocal["icono"], string> = {
  landing: "bg-coral/15 text-coral",
  carta: "bg-brand/15 text-brand",
  ingreso: "bg-amber-400/15 text-amber-600",
  salon: "bg-emerald-400/15 text-emerald-600",
  caja: "bg-sky-400/15 text-sky-600",
  cocina: "bg-orange-400/15 text-orange-600",
  tv: "bg-violet-400/15 text-violet-600",
  jefe: "bg-rose-400/15 text-rose-600",
};

/**
 * Arma los enlaces reales de un local a partir de su slug.
 *
 * Cada puerta de entrada lleva `?sucursal=` (o va dentro de `/c/<slug>`), y al
 * abrirse la app deja fijado ese local, así el cliente, el garzón, la caja, la
 * cocina y el jefe entran siempre al restaurante correcto.
 */
export function enlacesDeSucursal(origin: string, slug: string): EnlaceLocal[] {
  const base = origin.replace(/\/$/, "");
  const con = (ruta: string) => `${base}${ruta}${ruta.includes("?") ? "&" : "?"}sucursal=${slug}`;
  return [
    {
      titulo: "Landing del local",
      detalle: "QR de bienvenida, promociones, ubicación y agenda.",
      url: `${base}/restaurante/${slug}`,
      icono: "landing",
    },
    {
      titulo: "Carta del cliente",
      detalle: "QR de las mesas y para compartir por redes.",
      url: `${base}/c/${slug}`,
      icono: "carta",
    },
    {
      titulo: "Ingreso del personal",
      detalle: "Garzones, caja y cocina entran con su PIN.",
      url: con("/ingreso"),
      icono: "ingreso",
    },
    {
      titulo: "Salón / garzones",
      detalle: "Mesas y comandas del local.",
      url: con("/garzon"),
      icono: "salon",
    },
    {
      titulo: "Caja",
      detalle: "Cobros, propinas y cierre del turno.",
      url: con("/caja"),
      icono: "caja",
    },
    {
      titulo: "Cocina",
      detalle: "Comandas que van saliendo.",
      url: con("/cocina"),
      icono: "cocina",
    },
    {
      titulo: "Pantalla de cocina (TV)",
      detalle: "Para dejar fija en la pantalla del pase.",
      url: con("/cocina-tv"),
      icono: "tv",
    },
    {
      titulo: "Panel del jefe de local",
      detalle: "Carta, equipo, mesas y ajustes.",
      url: con("/admin"),
      icono: "jefe",
    },
  ];
}

function FilaEnlace({
  e,
  nombre,
  qrAbierto,
  onQr,
}: {
  e: EnlaceLocal;
  nombre: string;
  qrAbierto: boolean;
  onQr: () => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const Icono = ICONOS[e.icono];
  const tono = TONOS[e.icono];

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(e.url);
      setCopiado(true);
      toast.success(`${e.titulo}: enlace copiado`);
      setTimeout(() => setCopiado(false), 1600);
    } catch {
      toast.error("No pudimos copiar; anótalo a mano");
    }
  };

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${e.titulo} de ${nombre}: ${e.url}`)}`;
  const correo =
    `mailto:?subject=${encodeURIComponent(`${e.titulo} · ${nombre}`)}` +
    `&body=${encodeURIComponent(`Acceso de ${e.titulo} para ${nombre}\n\nUso: ${e.detalle}\nRuta: ${e.url}`)}`;

  return (
    <div
      className={`group flex items-center gap-3 rounded-2xl border-2 p-2.5 pl-3 transition-all duration-200 ${
        qrAbierto
          ? "border-ink bg-ink/5"
          : "border-ink/10 bg-card hover:border-ink/30 hover:shadow-sm"
      }`}
    >
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tono}`} aria-hidden>
        <Icono className="size-5" strokeWidth={2.2} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold leading-tight">{e.titulo}</span>
        <span className="block truncate text-[11px] text-ink/50">{e.detalle}</span>
        <span className="block truncate font-mono text-[10px] text-ink/40">{e.url}</span>
      </span>

      <span className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          title={copiado ? "Copiado" : "Copiar enlace"}
          aria-label={`Copiar ${e.titulo}`}
          onClick={() => void copiar()}
          className={`grid size-9 place-items-center rounded-xl border-2 transition-all active:scale-95 ${
            copiado
              ? "border-emerald-500 bg-emerald-500 text-white"
              : "border-ink/10 bg-canvas text-ink/70 hover:border-ink hover:text-ink"
          }`}
        >
          {copiado ? <Check className="size-4" /> : <ClipboardCopy className="size-4" />}
        </button>
        <a
          href={whatsapp}
          target="_blank"
          rel="noreferrer"
          title="Enviar por WhatsApp"
          aria-label={`Enviar ${e.titulo} por WhatsApp`}
          className="grid size-9 place-items-center rounded-xl border-2 border-ink/10 bg-canvas text-ink/70 transition-all hover:border-ink hover:text-ink active:scale-95"
        >
          <Share2 className="size-4" />
        </a>
        <a
          href={correo}
          title="Enviar esta ruta por correo"
          aria-label={`Enviar ${e.titulo} por correo`}
          className="grid size-9 place-items-center rounded-xl border-2 border-ink/10 bg-canvas text-ink/70 transition-all hover:border-ink hover:text-ink active:scale-95"
        >
          <Mail className="size-4" />
        </a>
        <button
          type="button"
          title={qrAbierto ? "Cerrar QR" : "Ver QR"}
          aria-label={`QR de ${e.titulo}`}
          aria-pressed={qrAbierto}
          onClick={onQr}
          className={`grid size-9 place-items-center rounded-xl border-2 transition-all active:scale-95 ${
            qrAbierto
              ? "border-ink bg-ink text-canvas"
              : "border-ink/10 bg-canvas text-ink/70 hover:border-ink hover:text-ink"
          }`}
        >
          <QrCode className="size-4" />
        </button>
      </span>
    </div>
  );
}

export function EnlacesSucursal({ slug, nombre }: { slug: string; nombre: string }) {
  const [origin, setOrigin] = useState("");
  const [qrDe, setQrDe] = useState<string | null>(null);
  const [qr, setQr] = useState("");

  useEffect(() => setOrigin(window.location.origin), []);

  const enlaces = useMemo(
    () => (origin && slug ? enlacesDeSucursal(origin, slug) : []),
    [origin, slug],
  );

  const enlaceQr = useMemo(() => enlaces.find((e) => e.url === qrDe) ?? null, [enlaces, qrDe]);

  useEffect(() => {
    if (!qrDe) {
      setQr("");
      return;
    }
    void QRCode.toDataURL(qrDe, {
      width: 480,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#1a1a1a", light: "#ffffff" },
    })
      .then(setQr)
      .catch(() => setQr(""));
  }, [qrDe]);

  const copiarTodo = async () => {
    try {
      await navigator.clipboard.writeText(
        [`Accesos de ${nombre}`, ...enlaces.map((e) => `${e.titulo}: ${e.url}`)].join("\n"),
      );
      toast.success("Todos los enlaces copiados");
    } catch {
      toast.error("No pudimos copiar; anótalo a mano");
    }
  };

  const mensajeRutas = [
    `Accesos de ${nombre}`,
    "",
    "Guía de uso de cada ruta:",
    ...enlaces.flatMap((e) => [`${e.titulo}`, `Uso: ${e.detalle}`, `Ruta: ${e.url}`, ""]),
    "Cada enlace ya identifica la sucursal correcta. El ingreso del personal requiere su PIN y el panel del jefe requiere las credenciales del restaurante.",
  ].join("\n");

  const correoRutas =
    `mailto:?subject=${encodeURIComponent(`Rutas y accesos · ${nombre}`)}` +
    `&body=${encodeURIComponent(mensajeRutas)}`;

  if (enlaces.length === 0) return null;

  return (
    <section className="overflow-hidden rounded-2xl border-2 border-ink bg-canvas">
      <header className="flex flex-wrap items-center gap-3 border-b-2 border-ink bg-ink px-4 py-3 text-canvas">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-canvas/15">
          <Link2 className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-sm font-bold leading-tight">
            Enlaces para entregar al local
          </span>
          <span className="block truncate text-[11px] text-canvas/60">
            Cada enlace abre directamente en {nombre}
          </span>
        </span>
        <button
          type="button"
          onClick={() => void copiarTodo()}
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-canvas px-3 py-2 text-[11px] font-bold text-ink transition-all hover:scale-[1.03] active:scale-95"
        >
          <ClipboardCopy className="size-3.5" /> Copiar todos
        </button>
        <a
          href={correoRutas}
          title="Enviar por correo todas las rutas con su detalle de uso"
          className="flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-canvas/30 px-3 py-2 text-[11px] font-bold text-canvas transition-all hover:bg-canvas/10 active:scale-95"
        >
          <Mail className="size-3.5" /> Correo con rutas
        </a>
      </header>

      <div className="space-y-1.5 p-2.5">
        {enlaces.map((e) => (
          <FilaEnlace
            key={e.url}
            e={e}
            nombre={nombre}
            qrAbierto={qrDe === e.url}
            onQr={() => setQrDe(qrDe === e.url ? null : e.url)}
          />
        ))}
      </div>

      {enlaceQr && (
        <div className="mx-2.5 mb-2.5 overflow-hidden rounded-2xl border-2 border-ink bg-card">
          <div className="flex items-center justify-between border-b border-ink/10 px-4 py-2">
            <p className="text-xs font-bold">QR · {enlaceQr.titulo}</p>
            <button
              type="button"
              onClick={() => setQrDe(null)}
              aria-label="Cerrar QR"
              className="grid size-7 place-items-center rounded-lg text-ink/50 transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="p-4 text-center">
            {qr ? (
              <img
                src={qr}
                alt={`Código QR de ${enlaceQr.titulo}`}
                className="mx-auto size-44 rounded-xl border-2 border-ink/10"
              />
            ) : (
              <div className="mx-auto size-44 animate-pulse rounded-xl bg-ink/10" />
            )}
            <p className="mx-auto mt-2 max-w-xs break-all font-mono text-[10px] text-ink/50">
              {enlaceQr.url}
            </p>
            <p className="mt-1 text-[11px] text-ink/60">
              Imprímelo o muéstralo desde el teléfono para escanear.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
