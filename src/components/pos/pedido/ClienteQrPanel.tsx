import { useEffect, useRef, useState } from "react";
import { Camera, QrCode, Search, X } from "lucide-react";
import {
  fidelidadConfig,
  listarBeneficiosCliente,
  listarClientes,
  type BeneficioCliente,
  type Cliente,
  type FidelidadConfig,
} from "@/lib/fidelidad";

type BarcodeDetectorLike = {
  detect(video: HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
};

type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

type BarcodeWindow = Window & {
  BarcodeDetector?: BarcodeDetectorConstructor;
};

export function fechaActual() {
  return new Intl.DateTimeFormat("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

export function valorQr(raw: string) {
  try {
    const url = new URL(raw);
    return url.searchParams.get("telefono") ?? url.searchParams.get("phone") ?? raw;
  } catch {
    return raw.trim();
  }
}

export async function consultarClienteQr(value: string): Promise<{
  query: string;
  cliente: Cliente | null;
  beneficios: BeneficioCliente[];
  config: FidelidadConfig | null;
  error: string | null;
}> {
  const query = valorQr(value);
  if (!query) return { query, cliente: null, beneficios: [], config: null, error: null };
  const result = await listarClientes(query, 10);
  if (result.error) throw new Error(result.error);
  const cliente = result.clientes[0] ?? null;
  if (!cliente) {
    return {
      query,
      cliente: null,
      beneficios: [],
      config: null,
      error: "No encontramos un cliente con ese QR o teléfono.",
    };
  }
  const [beneficios, config] = await Promise.all([listarBeneficiosCliente(), fidelidadConfig()]);
  return {
    query,
    cliente,
    beneficios: beneficios.filter((beneficio) => beneficio.activo),
    config,
    error: null,
  };
}

export function ClienteQrPanel() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [beneficios, setBeneficios] = useState<BeneficioCliente[]>([]);
  const [config, setConfig] = useState<FidelidadConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const scannedRef = useRef(false);

  const stopCamera = () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setScanning(false);
  };

  useEffect(() => () => stopCamera(), []);

  const findCustomer = async (value: string) => {
    const q = valorQr(value);
    if (!q) return;
    setBusy(true);
    setError("");
    try {
      const result = await consultarClienteQr(q);
      setCliente(result.cliente);
      setQuery(result.query);
      setBeneficios(result.beneficios);
      setConfig(result.config);
      setError(result.error ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo consultar el cliente.");
    } finally {
      setBusy(false);
    }
  };

  const scan = async () => {
    const Detector = (window as BarcodeWindow).BarcodeDetector;
    if (!Detector) {
      setError("Este dispositivo no permite escanear desde la cámara. Busca por teléfono.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      const detector = new Detector({ formats: ["qr_code"] });
      setScanning(true);
      scannedRef.current = false;
      const tick = async () => {
        if (!videoRef.current || scannedRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const raw = codes[0]?.rawValue?.trim();
          if (raw) {
            scannedRef.current = true;
            stopCamera();
            await findCustomer(raw);
            return;
          }
        } catch {
          // La cámara puede entregar un frame sin foco; seguimos intentando.
        }
        frameRef.current = requestAnimationFrame(() => void tick());
      };
      frameRef.current = requestAnimationFrame(() => void tick());
    } catch {
      setError("No se pudo abrir la cámara. Revisa el permiso o usa la búsqueda manual.");
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setError("");
        }}
        className="mb-4 flex items-center gap-2 rounded-xl border-2 border-ink bg-lime px-3 py-2 text-sm font-semibold shadow-[2px_2px_0_0_var(--color-ink)]"
        title="Reconocer cliente por QR"
      >
        <QrCode className="size-4" aria-hidden /> Cliente QR
      </button>
    );
  }

  return (
    <section className="mb-4 overflow-hidden rounded-2xl border-2 border-ink bg-card shadow-[3px_3px_0_0_var(--color-ink)]">
      <div className="flex items-start justify-between gap-3 bg-ink px-4 py-3 text-canvas">
        <div>
          <p className="flex items-center gap-2 font-display font-semibold">
            <QrCode className="size-4" /> Cliente del club
          </p>
          <p className="mt-1 text-xs capitalize text-canvas/70">{fechaActual()}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            stopCamera();
            setOpen(false);
          }}
          aria-label="Cerrar reconocimiento QR"
        >
          <X className="size-5" />
        </button>
      </div>

      <div className="space-y-3 p-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void scan()}
            disabled={scanning || busy}
            className="flex items-center gap-2 rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold disabled:opacity-50"
          >
            <Camera className="size-4" /> {scanning ? "Apunta al QR…" : "Escanear QR"}
          </button>
          <div className="flex min-w-0 flex-1 gap-2">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void findCustomer(query);
              }}
              placeholder="Teléfono o contenido del QR"
              className="min-w-0 flex-1 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => void findCustomer(query)}
              disabled={busy || !query.trim()}
              className="rounded-xl border-2 border-ink bg-lime px-3 py-2 font-semibold disabled:opacity-50"
              aria-label="Buscar cliente"
            >
              <Search className="size-4" />
            </button>
          </div>
        </div>

        {scanning && (
          <video
            ref={videoRef}
            muted
            playsInline
            className="aspect-video w-full rounded-xl border-2 border-ink bg-black object-cover"
            aria-label="Vista de cámara para escanear QR"
          />
        )}
        {busy && (
          <p className="text-sm text-ink/60" role="status">
            Consultando cliente…
          </p>
        )}
        {error && (
          <p className="rounded-lg bg-coral/30 px-3 py-2 text-sm" role="alert">
            {error}
          </p>
        )}

        {cliente && (
          <div className="rounded-xl border-2 border-ink bg-lime/30 p-3">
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
    </section>
  );
}
