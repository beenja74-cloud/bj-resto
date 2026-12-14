import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Globe2,
  Loader2,
  RefreshCw,
  Send,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import {
  actualizarColaboracionEstado,
  fetchAuditoriasWeb,
  fetchColaboraciones,
  guardarAuditoriaWeb,
  type AuditoriaWeb,
  type Colaboracion,
  type ColaboracionEstado,
} from "@/lib/colaboraciones";

const card = "rounded-2xl border-2 border-ink bg-card p-4 shadow-[3px_3px_0_0_var(--color-ink)]";
const input =
  "min-w-0 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm outline-none focus:shadow-[2px_2px_0_0_var(--color-ink)]";
const estadoTexto: Record<ColaboracionEstado, string> = {
  pendiente: "Pendiente",
  contactado: "Contactado",
  en_proceso: "En proceso",
  cerrado: "Cerrado",
  descartado: "Descartado",
};

export function ColaboracionesPanel() {
  const [colaboraciones, setColaboraciones] = useState<Colaboracion[]>([]);
  const [auditorias, setAuditorias] = useState<AuditoriaWeb[]>([]);
  const [url, setUrl] = useState(() =>
    typeof window === "undefined" ? "" : `${window.location.origin}/carta`,
  );
  const [busy, setBusy] = useState(true);
  const [auditBusy, setAuditBusy] = useState(false);
  const [error, setError] = useState("");

  const cargar = async () => {
    setBusy(true);
    try {
      const [nuevasColaboraciones, nuevasAuditorias] = await Promise.all([
        fetchColaboraciones(),
        fetchAuditoriasWeb(),
      ]);
      setColaboraciones(nuevasColaboraciones);
      setAuditorias(nuevasAuditorias);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar el panel desarrollador");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, []);

  async function cambiarEstado(id: string, estado: ColaboracionEstado) {
    try {
      await actualizarColaboracionEstado(id, estado);
      setColaboraciones((actuales) =>
        actuales.map((item) => (item.id === id ? { ...item, estado } : item)),
      );
      toast.success("Estado actualizado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo actualizar");
    }
  }

  async function auditar() {
    const objetivo = url.trim();
    if (!/^https?:\/\//i.test(objetivo)) {
      toast.error("Usa una URL completa, por ejemplo https://tusitio.cl");
      return;
    }
    setAuditBusy(true);
    try {
      const response = await fetch(objetivo, { headers: { Accept: "text/html" } });
      if (!response.ok) throw new Error(`El sitio respondió ${response.status}`);
      const html = await response.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const checks: AuditoriaWeb["hallazgos"] = [
        {
          clave: "title",
          titulo: "Meta título",
          ok: Boolean(doc.querySelector("title")?.textContent?.trim()),
          detalle: "La página debe tener un título descriptivo.",
        },
        {
          clave: "description",
          titulo: "Meta descripción",
          ok: Boolean(
            doc.querySelector('meta[name="description"]')?.getAttribute("content")?.trim(),
          ),
          detalle: "Ayuda a presentar la página en buscadores.",
        },
        {
          clave: "viewport",
          titulo: "Viewport responsive",
          ok: Boolean(doc.querySelector('meta[name="viewport"]')),
          detalle: "Necesario para teléfonos, tablets y plegables.",
        },
        {
          clave: "canonical",
          titulo: "URL canónica",
          ok: Boolean(doc.querySelector('link[rel="canonical"]')),
          detalle: "Evita duplicidad de URLs públicas.",
        },
        {
          clave: "structured",
          titulo: "Contenido estructurado",
          ok: Boolean(doc.querySelector('script[type="application/ld+json"]')),
          detalle: "Recomendado para enriquecer resultados públicos.",
        },
        {
          clave: "cookies",
          titulo: "Consentimiento de cookies",
          ok: /cookies|analítica|analytics/i.test(doc.body?.textContent ?? ""),
          detalle: "La página debe informar sus cookies o analítica.",
        },
      ];
      const puntuacion = Math.round(
        (checks.filter((check) => check.ok).length / checks.length) * 100,
      );
      const estado: AuditoriaWeb["estado"] = puntuacion === 100 ? "completada" : "con_alertas";
      await guardarAuditoriaWeb({ url: objetivo, estado, puntuacion, hallazgos: checks });
      toast.success(`Auditoría guardada: ${puntuacion}/100`);
      await cargar();
    } catch (e) {
      const detalle = e instanceof Error ? e.message : "No se pudo leer el sitio";
      try {
        await guardarAuditoriaWeb({
          url: objetivo,
          estado: "fallida",
          puntuacion: 0,
          hallazgos: [{ clave: "fetch", titulo: "Lectura del sitio", ok: false, detalle }],
        });
        await cargar();
      } catch {
        // El error original es más útil para el desarrollador que el error de persistencia.
      }
      toast.error(`Auditoría fallida: ${detalle}`);
    } finally {
      setAuditBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/50">
            Producto y soporte
          </p>
          <h2 className="font-display text-2xl font-bold">Colaboraciones y auditoría web</h2>
          <p className="mt-1 text-sm text-ink/60">
            Las propuestas públicas y las revisiones técnicas quedan conectadas al backend del
            equipo.
          </p>
        </div>
        <button
          className="rounded-xl border-2 border-ink bg-card px-3 py-2 text-xs font-semibold"
          onClick={() => void cargar()}
          disabled={busy}
        >
          <RefreshCw className={`mr-1 inline size-3.5 ${busy ? "animate-spin" : ""}`} /> Actualizar
        </button>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-xl border-2 border-ink bg-coral/20 px-3 py-2 text-sm font-semibold"
        >
          {error}
        </p>
      )}

      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-display font-bold">
              <Globe2 className="size-4" /> Plugin de auditoría web
            </p>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink/60">
              Lee la respuesta HTML del sitio autorizado, revisa señales básicas de SEO, responsive,
              canonical y cookies, y guarda el resultado para seguimiento del equipo.
            </p>
          </div>
          <ShieldAlert className="size-5 text-coral" aria-hidden />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <input
            className={`${input} flex-1`}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://tu-sitio.cl"
            aria-label="URL a auditar"
          />
          <button
            className="rounded-xl border-2 border-ink bg-lime px-3 py-2 text-xs font-bold"
            onClick={() => void auditar()}
            disabled={auditBusy}
          >
            {auditBusy ? (
              <Loader2 className="mr-1 inline size-3.5 animate-spin" />
            ) : (
              <Send className="mr-1 inline size-3.5" />
            )}{" "}
            Auditar ahora
          </button>
        </div>
        {auditorias.length > 0 && (
          <div className="mt-4 space-y-2">
            {auditorias.slice(0, 5).map((auditoria) => (
              <details
                key={auditoria.id}
                className="rounded-xl border-2 border-ink/15 bg-canvas p-3"
              >
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-xs font-semibold">
                  <span
                    className={`rounded-lg border-2 border-ink px-2 py-0.5 ${auditoria.puntuacion === 100 ? "bg-lime/50" : "bg-butter"}`}
                  >
                    {auditoria.puntuacion}/100
                  </span>
                  <span className="min-w-0 flex-1 truncate">{auditoria.url}</span>
                  <a
                    href={auditoria.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-ink/60 underline"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                </summary>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {auditoria.hallazgos.map((hallazgo) => (
                    <p
                      key={hallazgo.clave}
                      className="flex items-start gap-2 text-[11px] text-ink/65"
                    >
                      <CheckCircle2
                        className={`mt-0.5 size-3.5 shrink-0 ${hallazgo.ok ? "text-lime-foreground" : "text-coral"}`}
                      />{" "}
                      <span>
                        <strong>{hallazgo.titulo}:</strong> {hallazgo.ok ? "OK" : hallazgo.detalle}
                      </span>
                    </p>
                  ))}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>

      <section className={card}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-display font-bold">Propuestas recibidas</p>
          <span className="rounded-full border-2 border-ink bg-butter px-2 py-0.5 text-[11px] font-bold">
            {colaboraciones.length}
          </span>
        </div>
        {colaboraciones.length === 0 ? (
          <p className="mt-3 text-sm text-ink/60">Todavía no hay propuestas registradas.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {colaboraciones.map((item) => (
              <article key={item.id} className="rounded-xl border-2 border-ink/15 bg-canvas p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{item.nombre}</p>
                    <a className="text-xs underline" href={`mailto:${item.email}`}>
                      {item.email}
                    </a>
                  </div>
                  <select
                    className="rounded-lg border-2 border-ink bg-card px-2 py-1 text-xs font-semibold"
                    value={item.estado}
                    onChange={(e) =>
                      void cambiarEstado(item.id, e.target.value as ColaboracionEstado)
                    }
                  >
                    {Object.entries(estadoTexto).map(([value, texto]) => (
                      <option key={value} value={value}>
                        {texto}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-ink/70">{item.mensaje}</p>
                <p className="mt-2 text-[10px] text-ink/45">
                  {new Date(item.creado).toLocaleString("es-CL")}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
