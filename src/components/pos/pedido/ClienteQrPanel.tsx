import { useCallback, useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Camera, QrCode, Search, X } from "lucide-react";
import { type BeneficioCliente, type Cliente, type FidelidadConfig } from "@/lib/fidelidad";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { reportFlowError } from "@/lib/error-engine";
import { resolverErrorClienteQr, type ClienteQrErrorPhase } from "@/lib/cliente-qr-errors";
import {
  consultarClienteQr,
  errorQrNoCompatible,
  esQrDeMesa,
  fechaActual,
  valorQr,
} from "@/lib/cliente-qr-search";

type BarcodeDetectorLike = {
  detect(video: HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
};

type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

type BarcodeWindow = Window & {
  BarcodeDetector?: BarcodeDetectorConstructor;
};

type QrFlowStatus =
  "idle" | "starting_camera" | "scanning" | "looking_up" | "linked" | "not_found" | "error";

function registrarFallaQr(phase: ClienteQrErrorPhase, cause: unknown) {
  const failure = resolverErrorClienteQr(phase, cause);
  reportFlowError(`cliente.qr.${phase}`, new Error(failure.code), {
    step: phase,
    category: failure.category,
    meta: { componente: "ClienteQrPanel" },
  });
  return failure;
}

export function ClienteQrPanel() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [beneficios, setBeneficios] = useState<BeneficioCliente[]>([]);
  const [config, setConfig] = useState<FidelidadConfig | null>(null);
  const [flowStatus, setFlowStatus] = useState<QrFlowStatus>("idle");
  const [error, setError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const lookupGenerationRef = useRef(0);
  const cameraActive = flowStatus === "starting_camera" || flowStatus === "scanning";
  const busy = flowStatus === "looking_up";
  const scanning = cameraActive;

  const clearCustomer = useCallback(() => {
    setCliente(null);
    setBeneficios([]);
    setConfig(null);
  }, []);

  const releaseCamera = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    const stream = streamRef.current;
    streamRef.current = null;
    stream?.getTracks().forEach((track) => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const stopCamera = useCallback(() => {
    releaseCamera();
    setFlowStatus("idle");
  }, [releaseCamera]);

  const findCustomer = useCallback(
    async (value: string) => {
      const requestId = ++lookupGenerationRef.current;
      releaseCamera();
      const input = value.trim();
      if (!input) {
        setError("Escribe un teléfono o correo, o escanea el QR de un cliente.");
        setFlowStatus("error");
        return;
      }
      const qrError = errorQrNoCompatible(input);
      if (qrError) {
        clearCustomer();
        const failure = registrarFallaQr(
          "identity",
          new Error(esQrDeMesa(input) ? "QR_TABLE_CODE" : "QR_IDENTITY_MISSING"),
        );
        setError(failure.message);
        setFlowStatus("error");
        return;
      }
      const q = valorQr(input);
      if (!q) {
        const failure = registrarFallaQr("identity", new Error("QR_IDENTITY_MISSING"));
        setError(failure.message);
        setFlowStatus("error");
        return;
      }
      setFlowStatus("looking_up");
      setError("");
      clearCustomer();
      setQuery(q);
      try {
        const result = await consultarClienteQr(q);
        if (requestId !== lookupGenerationRef.current) return;
        if (!result.cliente) {
          const failure = registrarFallaQr("association", new Error("CLIENT_PROFILE_NOT_FOUND"));
          setError(failure.message);
          setFlowStatus("not_found");
          return;
        }
        setCliente(result.cliente);
        setBeneficios(result.beneficios);
        setConfig(result.config);
        setError(result.error ?? "");
        setFlowStatus("linked");
      } catch (cause) {
        if (requestId !== lookupGenerationRef.current) return;
        const failure = registrarFallaQr("lookup", cause);
        setError(failure.message);
        setFlowStatus("error");
      }
    },
    [clearCustomer, releaseCamera],
  );

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      lookupGenerationRef.current += 1;
      stopCamera();
      clearCustomer();
      setQuery("");
    } else {
      setError("");
      setFlowStatus("idle");
    }
    setOpen(nextOpen);
  };

  const startScan = () => {
    lookupGenerationRef.current += 1;
    releaseCamera();
    clearCustomer();
    setQuery("");
    setError("");
    setFlowStatus("starting_camera");
  };

  useEffect(() => {
    if (!open || !cameraActive) return;
    let cancelled = false;
    let terminal = false;
    let detectorFailures = 0;
    let scanTimeout: number | null = null;

    const fail = (phase: ClienteQrErrorPhase, cause: unknown) => {
      if (cancelled || terminal) return;
      terminal = true;
      releaseCamera();
      const failure = registrarFallaQr(phase, cause);
      setError(failure.message);
      setFlowStatus("error");
    };

    const startCamera = async () => {
      const Detector = (window as BarcodeWindow).BarcodeDetector;
      if (!Detector) {
        fail("scanner", new Error("QR_SCANNER_UNSUPPORTED"));
        return;
      }
      if (!window.isSecureContext) {
        fail("camera", new Error("QR_CAMERA_SECURE_CONTEXT_REQUIRED"));
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        fail("camera", new Error("QR_CAMERA_UNAVAILABLE"));
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) throw new Error("No se pudo preparar la vista de cámara.");
        video.srcObject = stream;
        await video.play();
        if (cancelled) return;

        let detector: BarcodeDetectorLike;
        try {
          detector = new Detector({ formats: ["qr_code"] });
        } catch (cause) {
          fail("scanner", cause);
          return;
        }
        setFlowStatus("scanning");
        scanTimeout = window.setTimeout(
          () => fail("scanner", new Error("QR_SCAN_TIMEOUT")),
          45_000,
        );

        const detectFrame = async () => {
          if (cancelled || terminal) return;
          try {
            const codes = await detector.detect(video);
            if (cancelled) return;
            detectorFailures = 0;
            const raw = codes.find((code) => code.rawValue?.trim())?.rawValue?.trim();
            if (raw) {
              terminal = true;
              releaseCamera();
              void findCustomer(raw);
              return;
            }
          } catch (cause) {
            detectorFailures += 1;
            if (detectorFailures >= 5) {
              fail("scanner", cause);
              return;
            }
          }
          if (!cancelled && !terminal) {
            frameRef.current = requestAnimationFrame(() => void detectFrame());
          }
        };
        frameRef.current = requestAnimationFrame(() => void detectFrame());
      } catch (cause) {
        fail("camera", cause);
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      if (scanTimeout !== null) window.clearTimeout(scanTimeout);
      releaseCamera();
    };
  }, [cameraActive, findCustomer, open, releaseCamera]);

  useEffect(() => {
    const onTenantChange = () => {
      lookupGenerationRef.current += 1;
      releaseCamera();
      clearCustomer();
      setQuery("");
      setError("");
      setFlowStatus("idle");
    };
    window.addEventListener("bjresto:tenant-change", onTenantChange);
    return () => window.removeEventListener("bjresto:tenant-change", onTenantChange);
  }, [clearCustomer, releaseCamera]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="mb-4 flex items-center gap-2 rounded-xl border-2 border-ink bg-lime px-3 py-2 text-sm font-semibold shadow-[2px_2px_0_0_var(--color-ink)]"
          title="Reconocer cliente por QR"
        >
          <QrCode className="size-4" aria-hidden /> Cliente QR
        </button>
      </DialogTrigger>
      {open && (
        <DialogPortal>
          <DialogOverlay className="z-[100] bg-ink/65 backdrop-blur-sm" />
          <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-[101] flex max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border-2 border-ink bg-card text-ink shadow-[5px_5px_0_0_var(--color-ink)] outline-none">
            <div className="relative bg-ink px-4 py-4 pr-14 text-canvas sm:px-5">
              <DialogTitle className="flex items-center gap-2 font-display text-lg font-semibold">
                <QrCode className="size-5" aria-hidden /> Reconocer cliente
              </DialogTitle>
              <DialogDescription className="mt-1 text-left text-xs text-canvas/70">
                Escanea el QR de fidelización o busca por teléfono/correo · {fechaActual()}
              </DialogDescription>
              <DialogClose asChild>
                <button
                  type="button"
                  aria-label="Cerrar reconocimiento QR"
                  className="absolute right-3 top-3 rounded-lg p-2 text-canvas hover:bg-canvas/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-canvas"
                >
                  <X className="size-5" />
                </button>
              </DialogClose>
            </div>

            <div className="min-h-0 space-y-3 overflow-y-auto p-3 sm:p-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={startScan}
                  disabled={scanning || busy}
                  className="flex items-center gap-2 rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold disabled:opacity-50"
                >
                  <Camera className="size-4" />{" "}
                  {flowStatus === "starting_camera"
                    ? "Abriendo cámara…"
                    : scanning
                      ? "Apunta al QR del cliente…"
                      : "Escanear QR"}
                </button>
                {scanning && (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm font-semibold"
                  >
                    Detener cámara
                  </button>
                )}
                <form
                  className="flex min-w-0 flex-1 gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void findCustomer(query);
                  }}
                >
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Teléfono o correo del cliente"
                    aria-label="Teléfono o correo del cliente"
                    autoComplete="off"
                    className="min-w-0 flex-1 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy || !query.trim()}
                    className="rounded-xl border-2 border-ink bg-lime px-3 py-2 font-semibold disabled:opacity-50"
                    aria-label="Buscar cliente"
                  >
                    <Search className="size-4" />
                  </button>
                </form>
              </div>

              {scanning && (
                <div className="space-y-2">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    autoPlay
                    className="aspect-video w-full rounded-xl border-2 border-ink bg-black object-cover"
                    aria-label="Vista de cámara para escanear el QR del cliente"
                  />
                  <p className="text-center text-xs text-ink/60" role="status">
                    {flowStatus === "starting_camera"
                      ? "Solicitando cámara…"
                      : "Mantén el QR del cliente dentro del encuadre."}
                  </p>
                </div>
              )}
              {busy && (
                <p className="text-sm text-ink/60" role="status">
                  Consultando cliente…
                </p>
              )}
              {flowStatus === "linked" && cliente && (
                <p
                  className="rounded-lg border border-lime-700/30 bg-lime/25 px-3 py-2 text-sm font-semibold"
                  role="status"
                >
                  Cliente reconocido y vinculado a la ficha de esta sucursal. No se consultaron
                  otros locales.
                </p>
              )}
              {error && (
                <p className="rounded-lg bg-coral/30 px-3 py-2 text-sm" role="alert">
                  {error}
                </p>
              )}

              {cliente && (
                <div className="rounded-xl border-2 border-ink bg-lime/30 p-3" aria-live="polite">
                  <p className="font-display text-lg font-semibold">
                    {cliente.nombre || "Cliente del club"}
                  </p>
                  <p className="text-sm text-ink/70">
                    {cliente.telefono || cliente.email || "Identidad reconocida"}
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg border border-ink/30 bg-card p-2">
                      <strong className="block text-base">{cliente.sellos}</strong> sellos
                    </div>
                    <div className="rounded-lg border border-ink/30 bg-card p-2">
                      <strong className="block text-base">{cliente.visitas}</strong> visitas
                    </div>
                    <div className="rounded-lg border border-ink/30 bg-card p-2">
                      <strong className="block text-base">{cliente.premios}</strong> premios
                    </div>
                  </div>
                  {config?.activo && (
                    <p className="mt-3 text-sm font-semibold">
                      Meta: {config.meta} sellos{config.premio ? ` · Premio: ${config.premio}` : ""}
                    </p>
                  )}
                  {beneficios.length > 0 && (
                    <div className="mt-2 space-y-1 text-sm">
                      <p className="font-semibold">Beneficios activos</p>
                      {beneficios.slice(0, 3).map((benefit) => (
                        <p key={benefit.id}>
                          • {benefit.nombre}: {benefit.recompensa}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </DialogPrimitive.Content>
        </DialogPortal>
      )}
    </Dialog>
  );
}
