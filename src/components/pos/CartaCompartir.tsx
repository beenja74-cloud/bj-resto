import { useEffect, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { cartaPublicUrl, type CartaTheme } from "@/lib/carta-theme";

/**
 * Tarjeta «comparte la carta» al pie de la carta pública.
 *
 * Dos caminos, ambos sin instalar nada:
 *  - QR de la carta: el de al lado lo escanea con la cámara y ya la tiene.
 *  - Botón de compartir del teléfono (`navigator.share`): abre la bandeja del
 *    sistema, con AirDrop, Bluetooth/Nearby, WhatsApp, mensajes, correo…
 *    Si el navegador no lo soporta (escritorio antiguo), se copia el enlace.
 *
 * Todo el texto y el encendido/apagado se configuran en Admin → Carta.
 */
function cartaRutaActual(pathname: string, search: string): string {
  const partes = pathname.split("/").filter(Boolean);
  const slug = (partes[0] === "carta" || partes[0] === "c") && partes[1] ? partes[1] : "";
  const mesa = new URLSearchParams(search).get("mesa") ?? "";
  const base = slug ? `/carta/${slug}` : "/carta";
  return mesa ? `${base}?mesa=${encodeURIComponent(mesa)}` : base;
}

export function CartaCompartir({
  theme,
  brandSoft,
  cornerClass,
}: {
  theme: CartaTheme;
  brandSoft?: CSSProperties | undefined;
  cornerClass: string;
}) {
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [canShare, setCanShare] = useState(false);

  // El enlace se arma en el navegador y respeta el local (y la mesa) que se
  // está viendo: el QR de una sucursal nunca debe abrir la carta de otra.
  useEffect(() => {
    const ruta = cartaRutaActual(window.location.pathname, window.location.search);
    setUrl(cartaPublicUrl(theme, window.location.origin, ruta));
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, [theme]);

  useEffect(() => {
    if (!url || !theme.share_qr_enabled) return;
    // El generador de QR se descarga sólo cuando hace falta (no en cada carta).
    void import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(url, {
          width: 640,
          margin: 1,
          errorCorrectionLevel: "M",
          color: { dark: "#1a1a1a", light: "#ffffff" },
        }),
      )
      .then(setQr)
      .catch(() => setQr(""));
  }, [url, theme.share_qr_enabled]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Enlace de la carta copiado");
    } catch {
      toast.error("No se pudo copiar. Mantén pulsado el enlace para copiarlo.");
    }
  }

  async function compartir() {
    if (!canShare) return copiar();
    try {
      await navigator.share({
        title: theme.share_title || theme.title || "Nuestra carta",
        text: theme.share_text || "Mira la carta con precios y disponibilidad",
        url,
      });
    } catch {
      /* el cliente cerró la bandeja de compartir: sin aviso */
    }
  }

  if (!theme.share_enabled) return null;

  return (
    <section className={`mt-3 border-2 border-ink bg-card p-4 text-center ${cornerClass}`}>
      <p className="font-display text-base font-bold">
        {theme.share_title || "Pásale la carta a quien está al lado 💛"}
      </p>
      {theme.share_text && <p className="mt-1 text-[12px] text-ink/60">{theme.share_text}</p>}

      {theme.share_qr_enabled && qr && (
        <div className="mt-3 flex flex-col items-center">
          <img
            src={qr}
            alt="Código QR para abrir la carta del local"
            className="h-40 w-40 border-2 border-ink bg-white p-1.5"
            style={{ imageRendering: "pixelated" }}
          />
          {theme.share_qr_note && (
            <p className="mt-1.5 text-[11px] text-ink/55">{theme.share_qr_note}</p>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => void compartir()}
          style={brandSoft}
          className={`rounded-full border-2 border-ink px-4 py-2 text-sm font-bold text-ink transition hover:bg-ink hover:text-canvas ${
            brandSoft ? "" : "bg-butter/50"
          }`}
        >
          <span aria-hidden>📲</span>{" "}
          {theme.share_button_label || "Compartir con quien está al lado"}
        </button>
        <button
          type="button"
          onClick={() => void copiar()}
          className="rounded-full border-2 border-ink bg-canvas px-4 py-2 text-sm font-semibold text-ink transition hover:bg-ink hover:text-canvas"
        >
          <span aria-hidden>🔗</span> Copiar enlace
        </button>
      </div>
      {!canShare && url && (
        <p className="mt-2 text-[11px] text-ink/45">
          En este equipo se copia el enlace; desde el teléfono se abre AirDrop, Bluetooth o
          WhatsApp.
        </p>
      )}
    </section>
  );
}
