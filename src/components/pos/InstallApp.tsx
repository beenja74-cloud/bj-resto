import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Download, Share, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
const InstallContext = createContext<{ prompt: InstallPrompt | null; installed: boolean }>({
  prompt: null,
  installed: false,
});

export function InstallAppProvider({ children }: { children: ReactNode }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(display-mode: standalone)");
    const refresh = () =>
      setInstalled(
        media.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
      );
    refresh();
    const capture = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const complete = () => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", complete);
    media.addEventListener("change", refresh);
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", complete);
      media.removeEventListener("change", refresh);
    };
  }, []);
  return (
    <InstallContext.Provider value={{ prompt, installed }}>{children}</InstallContext.Provider>
  );
}

export function InstallAppButton() {
  const { prompt, installed } = useContext(InstallContext);
  const [guide, setGuide] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    setIos(
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    );
  }, []);
  if (installed)
    return (
      <p className="mt-8 flex items-center gap-2 text-sm text-ink/60">
        <Smartphone className="size-4" aria-hidden />
        BJresto instalada
      </p>
    );
  async function install() {
    if (!prompt) {
      setGuide(true);
      return;
    }
    setBusy(true);
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      setGuide(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="outline" className="mt-8" disabled={busy} onClick={() => void install()}>
        <Download aria-hidden />
        {busy ? "Abriendo instalador…" : "Instalar BJresto"}
      </Button>
      <Dialog open={guide} onOpenChange={setGuide}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Instalar BJresto</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-ink/70">
            {ios
              ? "En Safari, pulsa Compartir y Añadir a pantalla de inicio."
              : "Abre bjresto.com en Chrome o Edge y elige Instalar app en el menú del navegador."}
          </p>
          <p className="text-sm text-ink/70">
            Antes de un corte, abre tus pantallas de trabajo con internet en este equipo. Sólo las
            pantallas y los datos ya guardados estarán disponibles sin conexión.
          </p>
          <p className="text-sm text-ink/70">
            Sin internet, las tablets no comparten cambios entre sí. La impresión local requiere una
            impresora y una conexión configuradas.
          </p>
          {ios && <Share className="size-5 text-ink" aria-hidden />}
          <Button asChild>
            <a href="https://bjresto.com/entrar" target="_blank" rel="noopener noreferrer">
              <Smartphone aria-hidden />
              Abrir app publicada
            </a>
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
