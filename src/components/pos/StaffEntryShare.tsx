import { useState } from "react";
import { Copy, Download, QrCode } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { entryUrl } from "@/lib/entry-routing";

export function StaffEntryShare({ slug, nombre }: { slug: string; nombre: string }) {
  const [open, setOpen] = useState(false);
  const [qr, setQr] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");

  async function generate() {
    if (busy) return;
    setOpen(true);
    setBusy(true);
    setError("");
    const link = `${window.location.origin}${entryUrl("/ingreso", slug)}`;
    setUrl(link);
    try {
      const { default: QRCode } = await import("qrcode");
      setQr(await QRCode.toDataURL(link, { width: 640, margin: 2, errorCorrectionLevel: "M" }));
    } catch {
      setError("No pudimos generar el QR. Puedes copiar el enlace o reintentar.");
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${entryUrl("/ingreso", slug)}`);
      toast.success("Enlace de ingreso del personal copiado");
    } catch {
      setUrl(`${window.location.origin}${entryUrl("/ingreso", slug)}`);
      setOpen(true);
    }
  }
  return (
    <section className="space-y-3 border-b-2 border-ink/15 pb-4">
      <div>
        <h2 className="font-display text-base font-semibold">Acceso del personal</h2>
        <p className="text-sm text-ink/60">{nombre}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void copy()}>
          <Copy aria-hidden />
          Copiar enlace
        </Button>
        <Button variant="outline" onClick={() => void generate()}>
          <QrCode aria-hidden />
          QR del personal
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[min(28rem,calc(100vw-2rem))] bg-card text-ink">
          <DialogTitle>Ingreso del personal · {nombre}</DialogTitle>
          <DialogDescription>RUT y PIN. Este QR no es la carta de clientes.</DialogDescription>
          {busy && <p role="status">Generando QR…</p>}
          {qr && !busy && (
            <img
              src={qr}
              alt={`QR de ingreso del personal de ${nombre}`}
              className="mx-auto size-52"
            />
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <input
            aria-label="Enlace de ingreso del personal"
            readOnly
            value={url}
            className="min-w-0 w-full rounded-md border border-ink/20 bg-canvas px-3 py-2 text-sm"
            onFocus={(event) => event.target.select()}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void copy()}>
              <Copy aria-hidden />
              Copiar
            </Button>
            {qr && (
              <Button asChild>
                <a href={qr} download={`ingreso-personal-${slug}.png`}>
                  <Download aria-hidden />
                  Descargar QR
                </a>
              </Button>
            )}
            {error && (
              <Button variant="outline" onClick={() => void generate()}>
                Reintentar
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
