import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, CreditCard, FileUp, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MarketingPage } from "@/components/public/MarketingPage";
import { Button } from "@/components/ui/button";
import {
  archivoABase64,
  cargarEstadoContinuidad,
  enviarEncuestaContinuidad,
  leerTicketContinuidad,
  type ContinuidadDemoEstado,
} from "@/lib/demo-continuidad";

export const Route = createFileRoute("/continuidad-demo")({ component: ContinuidadDemoPage });

const MAX_FILE_BYTES = 2 * 1024 * 1024;

function formatDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString("es-CL", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function ContinuidadDemoPage() {
  const [ticket, setTicket] = useState<string | null>(null);
  const [estado, setEstado] = useState<ContinuidadDemoEstado | null>(null);
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [mejoras, setMejoras] = useState("");
  const [precio, setPrecio] = useState(12766);
  const [recomendacion, setRecomendacion] = useState<number | null>(null);
  const [facilidad, setFacilidad] = useState<number | null>(null);
  const [plan, setPlan] = useState<"basico" | "full" | "no_se">("basico");
  const [comprobante, setComprobante] = useState<File | null>(null);
  const [privacidadAceptada, setPrivacidadAceptada] = useState(false);
  const montoTransferencia = plan === "full" ? 41245 : plan === "basico" ? 15192 : null;

  useEffect(() => {
    const accessTicket = leerTicketContinuidad();
    setTicket(accessTicket);
    if (!accessTicket) {
      setCargando(false);
      return;
    }
    void cargarEstadoContinuidad(accessTicket)
      .then(setEstado)
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : "No pudimos validar el enlace.");
      })
      .finally(() => setCargando(false));
  }, []);

  async function enviar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ticket || !estado?.expirado) return;
    if (plan === "no_se") {
      toast.error(
        "Elige Básico o Full antes de transferir. Si aún no decides, consulta al equipo primero.",
      );
      return;
    }
    if (recomendacion === null || facilidad === null) {
      toast.error("Responde la recomendación y la facilidad de uso.");
      return;
    }
    if (!comprobante) {
      toast.error("Adjunta el comprobante de transferencia.");
      return;
    }
    if (!privacidadAceptada) {
      toast.error("Acepta el uso de datos para revisar tu solicitud.");
      return;
    }
    if (comprobante.size === 0 || comprobante.size > MAX_FILE_BYTES) {
      toast.error("El comprobante debe pesar menos de 2 MB.");
      return;
    }
    if (
      !(["application/pdf", "image/png", "image/jpeg", "image/webp"] as string[]).includes(
        comprobante.type,
      )
    ) {
      toast.error("Adjunta un PDF, PNG, JPG o WEBP.");
      return;
    }
    setEnviando(true);
    try {
      await enviarEncuestaContinuidad(ticket, {
        mejoras,
        precioMensual: precio,
        recomendacion,
        facilidad,
        plan,
        nombreComprobante: comprobante.name,
        mimeComprobante: comprobante.type,
        comprobanteBase64: await archivoABase64(comprobante),
        aceptaPrivacidad: privacidadAceptada,
      });
      setEstado((current) => (current ? { ...current, enviado: true } : current));
      toast.success("Recibimos tus respuestas y el comprobante.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo enviar la solicitud.");
    } finally {
      setEnviando(false);
    }
  }

  if (cargando) {
    return (
      <MarketingPage>
        <div className="mx-auto max-w-xl py-20 text-center text-sm font-semibold">
          Validando tu enlace seguro…
        </div>
      </MarketingPage>
    );
  }

  if (!ticket || !estado) {
    return (
      <MarketingPage>
        <div className="mx-auto max-w-xl rounded-2xl border-2 border-ink bg-card p-6 text-center shadow-[4px_4px_0_0_var(--color-ink)] sm:p-9">
          <ShieldCheck className="mx-auto size-8 text-coral" aria-hidden />
          <h1 className="mt-4 font-display text-2xl font-bold">Este enlace no está disponible</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink/65">
            Abre el enlace de continuidad que recibiste con los datos de tu demo o comunícate con el
            equipo BJresto.
          </p>
          <Link
            to="/presentacion"
            className="mt-5 inline-flex items-center gap-2 text-sm font-bold underline"
          >
            <ArrowLeft className="size-4" /> Volver a BJresto
          </Link>
        </div>
      </MarketingPage>
    );
  }

  if (!estado.expirado) {
    return (
      <MarketingPage>
        <div className="mx-auto max-w-xl rounded-2xl border-2 border-ink bg-card p-6 shadow-[4px_4px_0_0_var(--color-ink)] sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-coral">
            Tu demo sigue activa
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold">
            Gracias por probar BJresto, {estado.negocio}.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink/65">
            Tu periodo de 7 días termina el {formatDate(estado.demo_hasta)}. Al finalizar podrás
            responder la encuesta y, si quieres continuar, enviar tu comprobante desde esta misma
            dirección.
          </p>
        </div>
      </MarketingPage>
    );
  }

  if (estado.enviado) {
    return (
      <MarketingPage>
        <div className="mx-auto max-w-xl rounded-2xl border-2 border-ink bg-lime/25 p-6 shadow-[4px_4px_0_0_var(--color-ink)] sm:p-9">
          <CheckCircle2 className="size-9" aria-hidden />
          <h1 className="mt-4 font-display text-3xl font-bold">Recibimos tu solicitud.</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink/70">
            Revisaremos el comprobante y nos pondremos en contacto para confirmar la continuidad del
            servicio. La carga no activa el servicio automáticamente.
          </p>
        </div>
      </MarketingPage>
    );
  }

  return (
    <MarketingPage>
      <div className="mx-auto max-w-4xl">
        <header className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-coral">
            Terminó tu prueba gratuita
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold leading-tight sm:text-5xl">
            ¿Cómo te fue con BJresto?
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink/65">
            Gracias por probarlo en {estado.negocio}. Cuéntanos qué mejorarías y, si deseas
            continuar, revisa los planes y envía el comprobante. Activaremos el servicio una vez
            validado el pago.
          </p>
        </header>

        <section className="mt-6 grid gap-4 md:grid-cols-2" aria-label="Planes disponibles">
          <article className="rounded-2xl border-2 border-ink bg-card p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-ink/55">Básico</p>
            <p className="mt-1 font-display text-3xl font-bold">
              $12.766 <span className="text-sm">+ IVA/mes</span>
            </p>
            <p className="mt-2 text-sm text-ink/65">Carta digital y landing de tu negocio.</p>
          </article>
          <article className="rounded-2xl border-2 border-ink bg-lime/25 p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-ink/55">Full</p>
            <p className="mt-1 font-display text-3xl font-bold">
              $34.660 <span className="text-sm">+ IVA/mes</span>
            </p>
            <p className="mt-2 text-sm text-ink/65">
              Desde $34.660 + IVA / mes. Operación, landing, carta personalizada, garzones
              ilimitados y mejoras continuas. El valor final depende de las vistas y funciones
              solicitadas.
            </p>
          </article>
        </section>

        <div className="mt-4 rounded-2xl border-2 border-ink bg-card p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold">
            <CreditCard className="size-5" /> Transferencia Mercado Pago
          </h2>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-ink/55">Titular</dt>
              <dd className="font-semibold">{estado.transferencia?.titular}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink/55">RUT</dt>
              <dd className="font-semibold">{estado.transferencia?.rut_titular}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink/55">Tipo de cuenta</dt>
              <dd className="font-semibold">{estado.transferencia?.tipo_cuenta}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink/55">Número de cuenta</dt>
              <dd className="font-semibold">{estado.transferencia?.numero_cuenta}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink/55">Correo</dt>
              <dd className="font-semibold">{estado.transferencia?.correo}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-ink/60">
            Se emite factura electrónica y se agrega IVA. Pronto aceptaremos pagos en línea mediante
            pasarelas de pago. {estado.transferencia?.instrucciones}
          </p>
        </div>

        <form
          onSubmit={(event) => void enviar(event)}
          className="mt-6 space-y-5 rounded-2xl border-2 border-ink bg-card p-5 sm:p-7"
        >
          <h2 className="font-display text-2xl font-bold">Encuesta de salida</h2>
          <label className="block text-sm font-semibold" htmlFor="trial-mejoras">
            ¿Qué mejorarías o qué función agregarías?
            <textarea
              id="trial-mejoras"
              maxLength={2000}
              value={mejoras}
              onChange={(event) => setMejoras(event.target.value)}
              required
              rows={3}
              className="mt-2 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 font-normal"
            />
          </label>
          <label className="block text-sm font-semibold" htmlFor="trial-precio">
            ¿Cuánto estarías dispuesto/a a pagar al mes por este software? (CLP, antes de IVA)
            <input
              id="trial-precio"
              type="number"
              min={0}
              max={10000000}
              step={1}
              value={precio}
              onChange={(event) => setPrecio(Number(event.target.value))}
              required
              className="mt-2 block w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 font-normal"
            />
          </label>
          <fieldset>
            <legend className="text-sm font-semibold">
              ¿Qué tan recomendable es BJresto para un colega? (0 a 10)
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {Array.from({ length: 11 }, (_, value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={recomendacion === value}
                  onClick={() => setRecomendacion(value)}
                  className={`size-10 rounded-lg border-2 border-ink text-sm font-bold ${recomendacion === value ? "bg-lime" : "bg-canvas"}`}
                >
                  {value}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-semibold">
              ¿Qué tan fácil fue usarlo? (1 = difícil, 5 = muy fácil)
            </legend>
            <div className="mt-2 flex gap-2">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={facilidad === value}
                  onClick={() => setFacilidad(value)}
                  className={`size-10 rounded-lg border-2 border-ink text-sm font-bold ${facilidad === value ? "bg-lime" : "bg-canvas"}`}
                >
                  {value}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-semibold">¿Qué plan te interesa?</legend>
            <div className="mt-2 flex flex-wrap gap-4 text-sm">
              {(["basico", "full", "no_se"] as const).map((value) => (
                <label key={value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="plan"
                    value={value}
                    checked={plan === value}
                    onChange={() => setPlan(value)}
                  />
                  {value === "no_se" ? "Aún no lo sé" : `Plan ${value}`}
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-ink/60">
              Total mensual a transferir con IVA:{" "}
              {montoTransferencia === null
                ? "elige un plan para conocer el monto"
                : `$${montoTransferencia.toLocaleString("es-CL")}`}
              . Se emite factura electrónica.
            </p>
          </fieldset>
          <label className="block text-sm font-semibold" htmlFor="trial-comprobante">
            Comprobante de transferencia (PDF, PNG, JPG o WEBP; máximo 2 MB)
            <span className="mt-2 flex items-center gap-2 rounded-xl border-2 border-dashed border-ink/40 bg-canvas px-3 py-3 font-normal">
              <FileUp className="size-5" />
              {comprobante ? comprobante.name : "Seleccionar archivo"}
            </span>
            <input
              id="trial-comprobante"
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              onChange={(event) => setComprobante(event.target.files?.[0] ?? null)}
              className="sr-only"
              required
            />
          </label>
          <label className="flex items-start gap-2 text-xs leading-relaxed text-ink/60">
            <input
              type="checkbox"
              checked={privacidadAceptada}
              onChange={(event) => setPrivacidadAceptada(event.target.checked)}
              required
              className="mt-0.5"
            />
            <span>
              Autorizo a BJresto a usar estas respuestas y el comprobante únicamente para evaluar
              mejoras y verificar mi solicitud de continuidad. El archivo será privado y sólo
              accesible al equipo autorizado. No subas documentos distintos a este pago.
            </span>
          </label>
          <Button
            type="submit"
            disabled={enviando}
            className="w-full rounded-xl border-2 border-ink bg-ink py-3 font-bold text-canvas"
          >
            {enviando ? "Enviando de forma segura…" : "Enviar encuesta y comprobante"}
          </Button>
        </form>
      </div>
    </MarketingPage>
  );
}
