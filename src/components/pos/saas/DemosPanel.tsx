import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import {
  actualizarDemoEstado,
  confirmarDemo,
  demoCartaUrl,
  eliminarDemo,
  fetchDemoSolicitudes,
  fetchDemoResumen,
  rechazarDemo,
  textoCredencialesDemo,
  whatsappConfirmacionUrl,
  whatsappSolicitudUrl,
  type DemoConfirmada,
  type DemoEstado,
  type DemoResumen,
  type DemoSolicitud,
} from "@/lib/demo";

const card = "rounded-2xl border-2 border-ink bg-card p-4";
const input = "rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const btnSoft = "rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold";
const btnAction = "rounded-xl border-2 border-ink bg-lime px-3 py-2 text-sm font-semibold";

const ESTADOS: { id: "todas" | DemoEstado; texto: string }[] = [
  { id: "todas", texto: "Todas" },
  { id: "pendiente", texto: "Pendientes" },
  { id: "en_preparacion", texto: "En preparación" },
  { id: "confirmado", texto: "Confirmadas" },
  { id: "contactado", texto: "Contactadas" },
  { id: "convertido", texto: "Convertidas" },
  { id: "descartado", texto: "Descartadas" },
  { id: "eliminada", texto: "Eliminadas" },
  { id: "vencida", texto: "Vencidas" },
];

const ESTADO_TEXTO: Record<DemoEstado, string> = {
  pendiente: "Pendiente",
  en_preparacion: "En preparación",
  confirmado: "Confirmada",
  contactado: "Contactada",
  convertido: "Convertida",
  descartado: "Descartada",
  eliminada: "Eliminada",
  vencida: "Vencida",
};

function fecha(fechaIso: string | null): string {
  if (!fechaIso) return "Aún no activada";
  return new Date(`${fechaIso}T12:00:00`).toLocaleDateString("es-CL", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function fechaHora(fechaIso: string): string {
  return new Date(fechaIso).toLocaleString("es-CL", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function estadoTone(estado: DemoEstado): string {
  if (estado === "pendiente") return "bg-butter/75";
  if (estado === "en_preparacion") return "bg-lila/45";
  if (estado === "confirmado") return "bg-lime/45";
  if (estado === "contactado") return "bg-sky/35";
  if (estado === "convertido") return "bg-lime/65";
  return "bg-ink/10";
}

function esConfirmable(demo: DemoSolicitud): boolean {
  return demo.estado === "pendiente" || demo.estado === "en_preparacion";
}

export function DemosPanel({ onChanged }: { onChanged?: () => void }) {
  const [solicitudes, setSolicitudes] = useState<DemoSolicitud[]>([]);
  const [resumen, setResumen] = useState<DemoResumen>({
    pendientes: 0,
    en_preparacion: 0,
    confirmadas_hoy: 0,
    total: 0,
  });
  const [filtro, setFiltro] = useState<"todas" | DemoEstado>("todas");
  const [busca, setBusca] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [confirmada, setConfirmada] = useState<DemoConfirmada | null>(null);

  async function cargar() {
    setLoading(true);
    try {
      const [items, datosResumen] = await Promise.all([fetchDemoSolicitudes(), fetchDemoResumen()]);
      setSolicitudes(items);
      setResumen(datosResumen);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos cargar las solicitudes");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void cargar();
    const id = window.setInterval(() => void cargar(), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const visibles = useMemo(() => {
    const texto = busca.trim().toLowerCase();
    return solicitudes.filter((d) => {
      const coincideEstado = filtro === "todas" || d.estado === filtro;
      const coincideTexto =
        !texto ||
        [d.nombre, d.email, d.negocio, d.sucursal, d.ciudad, d.telefono]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(texto);
      return coincideEstado && coincideTexto;
    });
  }, [busca, filtro, solicitudes]);

  async function cambiarEstado(demo: DemoSolicitud, estado: Exclude<DemoEstado, "confirmado">) {
    if (demo.estado === estado) return;
    setBusyId(demo.id);
    try {
      if (estado === "descartado") {
        const motivo = window.prompt(
          `Motivo para rechazar la solicitud de ${demo.negocio}:`,
          demo.motivo ?? "",
        );
        if (motivo === null) return;
        if (!motivo.trim()) {
          toast.error("El rechazo necesita un motivo");
          return;
        }
        await rechazarDemo(demo.id, motivo);
      } else {
        await actualizarDemoEstado(demo.id, estado);
      }
      await cargar();
      onChanged?.();
      toast.success(`Solicitud marcada como ${ESTADO_TEXTO[estado].toLowerCase()}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos actualizar la solicitud");
    } finally {
      setBusyId(null);
    }
  }

  async function eliminar(demo: DemoSolicitud) {
    if (demo.estado === "confirmado") {
      toast.error("Una demo confirmada no se elimina; archiva el restaurante");
      return;
    }
    const motivo = window.prompt(
      `Motivo para eliminar la solicitud de ${demo.negocio}:`,
      "Solicitud duplicada o no corresponde",
    );
    if (motivo === null) return;
    if (!motivo.trim()) {
      toast.error("La eliminación necesita un motivo");
      return;
    }
    if (!window.confirm("La solicitud quedará ocultada, pero su historial se conservará.")) return;
    setBusyId(demo.id);
    try {
      await eliminarDemo(demo.id, motivo);
      await cargar();
      onChanged?.();
      toast.success("Solicitud eliminada del flujo activo");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos eliminar la solicitud");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmar(demo: DemoSolicitud) {
    if (
      !window.confirm(
        `¿Confirmar la demo de ${demo.negocio}? Se creará el restaurante, 7 días de prueba y una credencial temporal para enviar por WhatsApp.`,
      )
    )
      return;
    setBusyId(demo.id);
    try {
      const resultado = await confirmarDemo(demo.id, 7);
      setConfirmada(resultado);
      await cargar();
      onChanged?.();
      toast.success("Demo confirmada. Entrega la credencial por WhatsApp ahora.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos confirmar la demo");
    } finally {
      setBusyId(null);
    }
  }

  async function copiar(texto: string, mensaje = "Copiado") {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success(mensaje);
    } catch {
      toast.error("No pudimos copiar el contenido");
    }
  }

  const porAtender = resumen.pendientes + resumen.en_preparacion;

  return (
    <section className="space-y-3">
      {confirmada && (
        <EntregaCredencial demo={confirmada} onClose={() => setConfirmada(null)} onCopy={copiar} />
      )}

      <div className={`${card} flex flex-wrap items-center gap-3`}>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border-2 border-ink bg-butter">
            <ClipboardList className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold">Solicitudes de demo</h2>
            <p className="truncate text-xs text-ink/60">
              {porAtender} por gestionar · {resumen.confirmadas_hoy} confirmada(s) hoy ·{" "}
              {resumen.total} en total
            </p>
          </div>
        </div>
        <div className="rounded-xl border-2 border-ink bg-lime/45 px-3 py-2 text-center">
          <span className="block font-display text-lg font-bold leading-none">{porAtender}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wide">por atender</span>
        </div>
        <button className={btnSoft} onClick={() => void cargar()} disabled={loading}>
          <RefreshCw className={`mr-1 inline size-3.5 ${loading ? "animate-spin" : ""}`} />
          Actualizar
        </button>
      </div>

      <div className="rounded-2xl border-2 border-ink bg-sky/20 p-3 text-xs text-ink/75">
        <p className="flex gap-2 font-semibold">
          <ShieldCheck className="size-4 shrink-0" aria-hidden /> Flujo protegido: primero se revisa
          la solicitud; al confirmar se crea la demo y aparece una sola vez la credencial para
          enviarla por WhatsApp.
        </p>
      </div>

      <div className={`${card} flex flex-wrap items-center gap-2`}>
        <div className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 pb-1">
          {ESTADOS.map((estado) => (
            <button
              key={estado.id}
              onClick={() => setFiltro(estado.id)}
              className={`shrink-0 rounded-xl border-2 border-ink px-3 py-1.5 text-xs font-semibold ${filtro === estado.id ? "bg-ink text-canvas" : "bg-card"}`}
            >
              {estado.texto}
              {estado.id !== "todas" && (
                <span className="ml-1 text-[10px] opacity-60">
                  {solicitudes.filter((d) => d.estado === estado.id).length}
                </span>
              )}
            </button>
          ))}
        </div>
        <input
          className={`${input} min-w-52 flex-1`}
          value={busca}
          onChange={(event) => setBusca(event.target.value)}
          placeholder="Buscar nombre, correo o restaurante…"
          aria-label="Buscar solicitudes de demo"
        />
      </div>

      {error && (
        <div className={`${card} flex flex-wrap items-center gap-3 bg-destructive/15`} role="alert">
          <p className="flex-1 text-sm">{error}</p>
          <button className={btnSoft} onClick={() => void cargar()}>
            Reintentar
          </button>
        </div>
      )}

      {loading && solicitudes.length === 0 && (
        <p className="px-1 text-sm text-ink/60">Cargando solicitudes…</p>
      )}
      {!loading && !error && visibles.length === 0 && (
        <div className={`${card} text-center`}>
          <p className="font-display font-semibold">No hay solicitudes en este filtro.</p>
          <p className="mt-1 text-xs text-ink/60">
            Las nuevas solicitudes aparecerán aquí automáticamente.
          </p>
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-2">
        {visibles.map((demo) => {
          const carta = demoCartaUrl(demo);
          const whatsapp = whatsappSolicitudUrl(demo);
          const vencida = demo.demo_hasta
            ? new Date(`${demo.demo_hasta}T23:59:59`) < new Date()
            : false;
          return (
            <article key={demo.id} className={`${card} space-y-3`}>
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-lila/50 font-display text-sm font-bold">
                  {demo.nombre.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-display text-base font-bold">{demo.negocio}</h3>
                    <span
                      className={`rounded-lg border-2 border-ink px-2 py-0.5 text-[10px] font-bold ${estadoTone(demo.estado)}`}
                    >
                      {ESTADO_TEXTO[demo.estado]}
                    </span>
                  </div>
                  <p className="text-xs text-ink/60">
                    Solicitó {fechaHora(demo.creado)} · {demo.nombre}
                  </p>
                </div>
                {demo.estado !== "confirmado" && (
                  <select
                    className="max-w-32 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-[11px] font-semibold"
                    value={demo.estado}
                    disabled={busyId === demo.id}
                    onChange={(event) =>
                      void cambiarEstado(
                        demo,
                        event.target.value as Exclude<DemoEstado, "confirmado">,
                      )
                    }
                    aria-label={`Estado de la solicitud de ${demo.negocio}`}
                  >
                    {ESTADOS.filter(
                      (estado) =>
                        estado.id !== "todas" &&
                        estado.id !== "confirmado" &&
                        estado.id !== "eliminada" &&
                        estado.id !== "vencida",
                    ).map((estado) => (
                      <option key={estado.id} value={estado.id}>
                        {estado.texto}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid gap-2 text-xs sm:grid-cols-2">
                <a
                  href={`mailto:${demo.email}`}
                  className="flex min-w-0 items-center gap-2 truncate font-semibold underline-offset-2 hover:underline"
                >
                  <Mail className="size-3.5 shrink-0" aria-hidden /> {demo.email}
                </a>
                {demo.telefono ? (
                  <a
                    href={`tel:${demo.telefono}`}
                    className="flex min-w-0 items-center gap-2 truncate font-semibold underline-offset-2 hover:underline"
                  >
                    <Phone className="size-3.5 shrink-0" aria-hidden /> {demo.telefono}
                  </a>
                ) : (
                  <span className="flex items-center gap-2 text-ink/45">
                    <Phone className="size-3.5" aria-hidden /> Sin WhatsApp
                  </span>
                )}
                <span className="flex items-center gap-2 text-ink/65">
                  <MapPin className="size-3.5 shrink-0" aria-hidden /> {demo.sucursal}
                  {demo.ciudad ? ` · ${demo.ciudad}` : ""}
                </span>
                <span className="flex items-center gap-2 text-ink/65">
                  <UserRound className="size-3.5" aria-hidden />{" "}
                  {demo.tipo_negocio || "Tipo no indicado"}
                </span>
              </div>

              <div
                className={`rounded-xl border-2 border-ink px-3 py-2 text-xs ${demo.demo_hasta ? (vencida ? "bg-destructive/15" : "bg-lime/25") : "bg-butter/45"}`}
              >
                {demo.demo_hasta ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      Demo: {fecha(demo.demo_desde)} → {fecha(demo.demo_hasta)}
                    </span>
                    <span>
                      {vencida
                        ? "Periodo finalizado"
                        : demo.acceso_activo
                          ? "Acceso activo"
                          : "Acceso pendiente"}
                    </span>
                  </div>
                ) : (
                  <span className="font-semibold">
                    Aún no se crean demo ni credenciales. Confirma sólo después de revisar la
                    solicitud.
                  </span>
                )}
              </div>

              {demo.mensaje && (
                <div className="flex gap-2 rounded-xl border-2 border-ink/15 bg-canvas px-3 py-2 text-xs text-ink/70">
                  <MessageCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <p className="line-clamp-3">{demo.mensaje}</p>
                </div>
              )}

              {demo.motivo && (
                <div className="rounded-xl border-2 border-ink/15 bg-destructive/10 px-3 py-2 text-xs">
                  <strong>Motivo registrado:</strong> {demo.motivo}
                </div>
              )}

              <div className="flex flex-wrap gap-2 border-t-2 border-ink/10 pt-3">
                {esConfirmable(demo) && (
                  <button
                    className={btnAction}
                    disabled={busyId === demo.id}
                    onClick={() => void confirmar(demo)}
                  >
                    {busyId === demo.id ? (
                      <Loader2 className="mr-1 inline size-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="mr-1 inline size-3.5" />
                    )}
                    Confirmar 7 días
                  </button>
                )}
                {whatsapp && (
                  <a href={whatsapp} target="_blank" rel="noreferrer" className={btnSoft}>
                    <MessageCircle className="mr-1 inline size-3.5" /> WhatsApp
                  </a>
                )}
                {carta && (
                  <a href={carta} target="_blank" rel="noreferrer" className={btnSoft}>
                    <ExternalLink className="mr-1 inline size-3.5" /> Ver carta
                  </a>
                )}
                {demo.estado !== "confirmado" && demo.estado !== "eliminada" && (
                  <button
                    className="rounded-xl border-2 border-ink bg-destructive/15 px-3 py-2 text-sm font-semibold"
                    disabled={busyId === demo.id}
                    onClick={() => void eliminar(demo)}
                  >
                    <Trash2 className="mr-1 inline size-3.5" /> Eliminar
                  </button>
                )}
                {demo.estado === "confirmado" && (
                  <span className="ml-auto self-center text-[10px] font-semibold text-ink/55">
                    Las credenciales no se vuelven a mostrar. Si se pierden, genera una nueva desde
                    «Equipo y accesos».
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function EntregaCredencial({
  demo,
  onClose,
  onCopy,
}: {
  demo: DemoConfirmada;
  onClose: () => void;
  onCopy: (texto: string, mensaje?: string) => void;
}) {
  const whatsapp = whatsappConfirmacionUrl(demo);
  return (
    <div className="rounded-2xl border-2 border-ink bg-lime/30 p-4 shadow-[4px_4px_0_0_var(--color-ink)]">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid size-10 place-items-center rounded-xl border-2 border-ink bg-lime">
          <ShieldCheck className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display font-bold">Demo confirmada · entrega la credencial ahora</h3>
          <p className="mt-1 text-xs text-ink/70">
            La clave sólo está disponible en esta pantalla. Copia el mensaje o ábrelo en WhatsApp
            antes de cerrar o recargar.
          </p>
        </div>
        <button className={btnSoft} onClick={onClose}>
          Cerrar
        </button>
      </div>
      <div className="mt-3 rounded-xl border-2 border-ink bg-card p-3 font-mono text-xs leading-relaxed">
        <p>
          <strong>Correo:</strong> {demo.correo}
        </p>
        <p>
          <strong>Clave:</strong> {demo.clave}
        </p>
        <p>
          <strong>Prueba:</strong> {fecha(demo.demo_desde)} → {fecha(demo.demo_hasta)}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          className={btnSoft}
          onClick={() => void onCopy(textoCredencialesDemo(demo), "Credenciales copiadas")}
        >
          <Copy className="mr-1 inline size-3.5" /> Copiar credenciales
        </button>
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noreferrer" className={btnAction}>
            <Send className="mr-1 inline size-3.5" /> Enviar por WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}
