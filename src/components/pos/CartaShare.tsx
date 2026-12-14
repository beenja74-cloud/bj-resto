import { useEffect, useState } from "react";
import { normalizarSlug, sucursalActiva } from "@/lib/sucursal";
import { toast } from "sonner";
import QRCode from "qrcode";
import {
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Maximize2,
  Nfc,
  Printer,
  RefreshCw,
  Settings2,
  Share2,
  X,
} from "lucide-react";
import { BusyButton } from "./Loaders";
import { CartaView } from "./CartaView";
import { cartaPublicBase, useCartaTheme } from "@/lib/carta-theme";

type NdefWriter = {
  write: (msg: { records: { recordType: string; data: string }[] }) => Promise<void>;
};

/**
 * Previsualización en vivo de la carta pública + herramientas para entregar
 * el enlace al cliente (QR, compartir del sistema — Bluetooth/AirDrop/Nearby —,
 * NFC y copiar/imprimir).
 *
 * En el teléfono del garzón lo primero es el QR grande para mostrarlo al
 * cliente; la vista previa queda plegada para no estorbar. En escritorio se
 * ven las dos columnas. El modo se detecta solo y se puede forzar.
 */
export function CartaShare() {
  const [origin, setOrigin] = useState("");
  // Dominio público configurable: el QR de una URL de preview/localhost no
  // funciona en el teléfono del cliente.
  const [customBase, setCustomBase] = useState("");
  const [nonce, setNonce] = useState(0);
  const [qr, setQr] = useState("");
  const [showPreview, setShowPreview] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  // QR propio de esta sucursal y, si se quiere, de una mesa concreta.
  const [slug, setSlug] = useState("");
  const [mesa, setMesa] = useState("");

  const theme = useCartaTheme();
  // El enlace que puso el admin manda: es el mismo en todos los equipos.
  const base = theme.public_url
    ? cartaPublicBase(theme)
    : cartaPublicBase({ public_url: "" }, customBase || origin);
  // Con sucursal el enlace es `/c/<sucursal>`: cada local tiene su propio QR y
  // cada mesa puede tener el suyo (`?mesa=4`).
  const ruta = slug ? `/carta/${slug}` : "/carta";
  const url = base ? `${base}${ruta}${mesa ? `?mesa=${encodeURIComponent(mesa)}` : ""}` : "";
  const unreachable = /localhost|127\.0\.0\.1|id-preview|lovableproject|\.local/i.test(base);

  useEffect(() => {
    setOrigin(window.location.origin);
    setCustomBase(window.localStorage.getItem("orderly-carta-base") ?? "");
    setSlug(sucursalActiva()?.slug ?? "");
  }, []);

  function saveBase(value: string) {
    setCustomBase(value);
    window.localStorage.setItem("orderly-carta-base", value);
  }

  useEffect(() => {
    if (!url) return;
    void QRCode.toDataURL(url, {
      width: 800,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#1a1a1a", light: "#ffffff" },
    }).then(setQr);
  }, [url]);

  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  const canNfc = typeof window !== "undefined" && "NDEFReader" in window;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Enlace copiado");
    } catch {
      toast.error("No se pudo copiar el enlace");
    }
  }

  async function share() {
    try {
      await navigator.share({
        title: "Nuestra carta",
        text: "Mira la carta con precios y disponibilidad",
        url,
      });
    } catch {
      /* el usuario canceló */
    }
  }

  async function writeNfc() {
    try {
      const Ctor = (window as unknown as Record<string, new () => NdefWriter>)["NDEFReader"]!;
      const writer = new Ctor();
      toast.info("Acerca el tag NFC al teléfono…");
      await writer.write({ records: [{ recordType: "url", data: url }] });
      toast.success("Tag NFC grabado con la carta");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo escribir el tag NFC");
    }
  }

  function downloadQr() {
    const a = document.createElement("a");
    a.href = qr;
    a.download = "carta-qr.png";
    a.click();
  }

  function printQr() {
    const w = window.open("", "_blank", "width=520,height=680");
    if (!w) return;
    w.document.write(
      `<html><head><title>Carta QR</title></head><body style="font-family:system-ui;text-align:center;padding:40px">
        <h1 style="font-size:22px;margin:0 0 4px">Nuestra carta</h1>
        <p style="font-size:13px;color:#666;margin:0 0 24px">Escanea con la cámara de tu teléfono</p>
        <img src="${qr}" style="width:320px;height:320px" />
        <p style="font-size:12px;color:#888;margin-top:16px">${url}</p>
      </body></html>`,
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  const chip =
    "flex items-center gap-1.5 rounded-lg border-2 border-ink bg-canvas px-2.5 py-1.5 text-[11px] font-semibold";

  return (
    <>
      <section className="mb-6 grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Paso 1 — entregar la carta al cliente. Siempre primero. */}
        <div className="flex flex-col gap-3 rounded-2xl border-2 border-ink bg-card p-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <p className="min-w-0 font-display text-sm font-semibold">
              1 · Mostrar la carta al cliente
            </p>
            <button onClick={() => setShowSettings((v) => !v)} className={chip} title="Ajustes">
              <Settings2 className="size-3.5" /> Ajustes
            </button>
          </div>

          {qr ? (
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="group grid place-items-center rounded-xl border-2 border-ink bg-canvas p-3"
              title="Ampliar el QR a pantalla completa"
            >
              <img
                src={qr}
                alt="Código QR de la carta pública"
                className="aspect-square w-full max-w-[240px]"
              />
              <span className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-ink/60">
                <Maximize2 className="size-3.5" /> Tocar para ampliar
              </span>
            </button>
          ) : (
            <div className="grid h-52 place-items-center rounded-xl border-2 border-dashed border-ink/40 text-xs text-ink/50">
              Generando el QR…
            </div>
          )}

          <BusyButton
            busyLabel="Compartiendo…"
            onClick={() => share()}
            disabled={!canShare}
            title={
              canShare
                ? "Abre el menú del sistema"
                : "Compartir nativo no disponible en este navegador"
            }
            className="flex items-center justify-center gap-2 rounded-xl border-2 border-ink bg-lime px-3 py-3 text-sm font-bold text-lime-foreground disabled:opacity-50"
          >
            <Share2 className="size-4" /> Enviar por WhatsApp, AirDrop…
          </BusyButton>

          <div className="grid grid-cols-2 gap-2">
            <BusyButton
              busyLabel="Copiando…"
              onClick={() => copy()}
              className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-[11px] font-semibold"
            >
              <Copy className="size-3.5" /> Copiar link
            </BusyButton>
            <button
              onClick={downloadQr}
              disabled={!qr}
              className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-[11px] font-semibold disabled:opacity-50"
            >
              <Download className="size-3.5" /> Bajar QR
            </button>
            <button
              onClick={printQr}
              disabled={!qr}
              className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-[11px] font-semibold disabled:opacity-50"
            >
              <Printer className="size-3.5" /> Imprimir QR
            </button>
            <BusyButton
              busyLabel="Grabando…"
              onClick={() => writeNfc()}
              disabled={!canNfc}
              title={canNfc ? "Graba la URL en un tag NFC" : "NFC disponible en Chrome Android"}
              className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-[11px] font-semibold disabled:opacity-50"
            >
              <Nfc className="size-3.5" /> Grabar NFC
            </BusyButton>
          </div>

          {unreachable && (
            <p className="rounded-lg border-2 border-ink bg-coral px-2 py-1.5 text-[11px] font-semibold text-coral-foreground">
              Esta dirección sólo funciona en este equipo. Abre «Ajustes» y pega el dominio
              definitivo para que el cliente vea la carta al escanear.
            </p>
          )}

          {showSettings && (
            <div className="rounded-xl border-2 border-ink bg-canvas p-3">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                Dominio público del QR
              </label>
              <input
                value={theme.public_url || customBase}
                disabled={!!theme.public_url}
                onChange={(e) => saveBase(e.target.value.trim())}
                placeholder={origin || "https://mirestaurante.cl"}
                className="mt-1 w-full rounded-lg border-2 border-ink bg-card px-2.5 py-2 text-sm"
              />
              {theme.public_url && (
                <p className="mt-1 text-[11px] text-ink/50">
                  Esta dirección la fijó el administrador en Admin → Carta.
                </p>
              )}
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                    Sucursal del QR
                  </label>
                  <input
                    value={slug}
                    onChange={(e) => setSlug(normalizarSlug(e.target.value))}
                    placeholder="sin-sucursal"
                    className="mt-1 w-full rounded-lg border-2 border-ink bg-card px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                    Mesa (opcional)
                  </label>
                  <input
                    value={mesa}
                    inputMode="numeric"
                    onChange={(e) => setMesa(e.target.value.replace(/\D/g, ""))}
                    placeholder="4"
                    className="mt-1 w-full rounded-lg border-2 border-ink bg-card px-2.5 py-2 text-sm"
                  />
                </div>
              </div>
              <p className="mt-1 text-[11px] text-ink/50">
                Con sucursal, cada local tiene su propio QR; con mesa, el pedido llega ya asignado a
                esa mesa.
              </p>
              <p className="mt-1 break-all text-[11px] text-ink/50">
                El QR apunta a <span className="font-semibold">{url || "—"}</span>
              </p>
            </div>
          )}
        </div>

        {/* Paso 2 — vista previa de lo que ve el cliente. */}
        <div className="min-w-0 rounded-2xl border-2 border-ink bg-card p-4">
          <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:flex-wrap">
            <p className="min-w-0 truncate font-display text-sm font-semibold">
              2 · Lo que ve el cliente
            </p>
            <div className="flex flex-wrap justify-end gap-1.5 sm:ml-auto">
              <button onClick={() => setShowPreview((v) => !v)} className={chip}>
                {showPreview ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                {showPreview ? "Ocultar" : "Ver carta"}
              </button>
              <a href={url || "/carta"} target="_blank" rel="noreferrer" className={chip}>
                <ExternalLink className="size-3.5" /> Abrir
              </a>
            </div>
          </div>

          {showPreview && (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-ink/55">
                  Vista de escritorio, ajustada al ancho de la pantalla
                </span>
                <button onClick={() => setNonce((n) => n + 1)} className={`${chip} ml-auto`}>
                  <RefreshCw className="size-3.5" /> Actualizar
                </button>
              </div>

              {/* Sin <iframe>: el navegador o el hosting pueden bloquear el
                  anidado y dejar un recuadro en blanco. Se dibuja la carta
                  real de escritorio, escalada al ancho disponible. */}
              <div className="overflow-hidden rounded-xl border-2 border-ink bg-canvas p-3">
                <div className="h-[460px] w-full overflow-hidden rounded-lg border-2 border-ink bg-white sm:h-[520px]">
                  <div
                    className="h-[742px] origin-top-left overflow-y-auto"
                    style={{ width: "142.857%", transform: "scale(0.7)" }}
                  >
                    <CartaView refreshKey={nonce} layout="desktop" />
                  </div>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-ink/50">
                Los cambios de precio, foto o disponibilidad aparecen aquí al pulsar «Actualizar».
              </p>
            </>
          )}
        </div>
      </section>

      {/* QR a pantalla completa para mostrarlo al cliente en la mesa. */}
      {fullscreen && qr && (
        <div
          role="dialog"
          aria-label="Código QR de la carta"
          onClick={() => setFullscreen(false)}
          className="fixed inset-0 z-50 grid place-items-center bg-ink/90 p-6"
        >
          <div className="w-full max-w-sm rounded-2xl border-2 border-ink bg-card p-5 text-center">
            <p className="font-display text-lg font-bold">Escanea con la cámara</p>
            <img src={qr} alt="Código QR de la carta pública" className="mt-3 w-full" />
            <p className="mt-2 break-all text-[11px] text-ink/50">{url}</p>
            <button
              onClick={() => setFullscreen(false)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border-2 border-ink bg-canvas px-4 py-2 text-sm font-semibold"
            >
              <X className="size-4" /> Cerrar
            </button>
          </div>
        </div>
      )}
    </>
  );
}
