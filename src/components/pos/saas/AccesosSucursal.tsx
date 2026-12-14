/**
 * Credenciales de entrada de un restaurante, desde el panel de desarrollo.
 *
 * El equipo genera correo + clave inicial y se los entrega al local. El
 * restaurante entra a /acceso, escribe esos datos y queda amarrado a SU
 * sucursal como administrador. Quitar la credencial le corta el acceso.
 *
 * Seguridad: la clave se muestra UNA sola vez, justo cuando se genera. En la
 * base queda cifrada, así que ni el panel ni nadie con acceso a los datos
 * puede volver a leerla. Si se pierde, se genera una nueva.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, KeyRound, Mail, RefreshCw, Send, Trash2, UserPlus } from "lucide-react";
import { crearAcceso, fetchAccesos, revocarAcceso, type AccesoRestaurante } from "@/lib/saas";

const input = "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const btn = "rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold";
const chip = "rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold";

export function AccesosSucursal({
  sucursalId,
  nombre,
  puedeEditar,
}: {
  sucursalId: string;
  nombre: string;
  puedeEditar: boolean;
}) {
  const [filas, setFilas] = useState<AccesoRestaurante[]>([]);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [busy, setBusy] = useState(false);
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  /** Claves recién generadas en esta pantalla: correo → clave en texto. */
  const [recien, setRecien] = useState<Record<string, string>>({});

  const cargar = async () => {
    try {
      setFilas(await fetchAccesos(sucursalId));
      setEstado("listo");
    } catch (e) {
      setEstado("error");
      toast.error(e instanceof Error ? e.message : "No pudimos leer las credenciales");
    }
  };

  useEffect(() => {
    void cargar();
    setRecien({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sucursalId]);

  /** Enlace público sin credenciales; correo y clave nunca van en la URL. */
  const enlaceDirecto = () => `${window.location.origin}/acceso`;

  /** Mensaje único para copiar o abrir en WhatsApp, con las credenciales visibles. */
  const mensajeAcceso = (correoAcceso: string, claveAcceso: string) =>
    `Acceso a tu sistema (${nombre})\n\n` +
    `Entra desde: ${enlaceDirecto()}\n\n` +
    `Si te pide los datos:\nCorreo: ${correoAcceso}\nClave: ${claveAcceso}\n\n` +
    `El enlace vence en 72 horas. Guarda estas credenciales en un lugar seguro.`;

  const copiar = async (correoAcceso: string, claveAcceso: string) => {
    const texto = mensajeAcceso(correoAcceso, claveAcceso);
    try {
      await navigator.clipboard.writeText(texto);
      toast.success("Enlace y credenciales copiados");
    } catch {
      toast.error("No pudimos copiar; anótalas a mano");
    }
  };

  const whatsapp = (correoAcceso: string, claveAcceso: string) =>
    `https://wa.me/?text=${encodeURIComponent(mensajeAcceso(correoAcceso, claveAcceso))}`;

  const correoElectronico = (correoAcceso: string, claveAcceso: string) =>
    `mailto:${encodeURIComponent(correoAcceso)}?subject=${encodeURIComponent(`Acceso a ${nombre}`)}&body=${encodeURIComponent(mensajeAcceso(correoAcceso, claveAcceso))}`;

  const generar = async (correoAcceso: string, claveElegida?: string) => {
    setBusy(true);
    try {
      const r = await crearAcceso({
        sucursalId,
        correo: correoAcceso,
        clave: claveElegida?.trim() || null,
      });
      setRecien((p) => ({ ...p, [r.correo.toLowerCase()]: r.clave }));
      await cargar();
      toast.success("Credencial lista · cópiala ahora, no se vuelve a mostrar");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo generar");
    } finally {
      setBusy(false);
    }
  };

  const crear = async () => {
    await generar(correo.trim(), clave);
    setCorreo("");
    setClave("");
  };

  const quitar = async (a: AccesoRestaurante) => {
    if (!window.confirm(`¿Quitar el acceso de ${a.correo}? Dejará de poder entrar.`)) return;
    setBusy(true);
    try {
      await revocarAcceso(a.id);
      setRecien((p) => {
        const c = { ...p };
        delete c[a.correo.toLowerCase()];
        return c;
      });
      await cargar();
      toast.success("Acceso retirado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo quitar");
    } finally {
      setBusy(false);
    }
  };

  const vencida = (a: AccesoRestaurante) =>
    !a.usado_at && !!a.expira_at && new Date(a.expira_at).getTime() < Date.now();

  return (
    <section className="space-y-2 rounded-xl border-2 border-ink bg-canvas p-3">
      <p className="flex items-center gap-2 font-display text-sm font-semibold">
        <KeyRound className="size-4" aria-hidden /> Credenciales del restaurante
      </p>
      <p className="text-[11px] text-ink/60">
        Mándale al local su <strong>enlace de entrada</strong>: lo abre y entra sin escribir nada.
        El botón de WhatsApp incluye también el correo y la clave para que pueda entrar aunque el
        enlace no complete los campos. Al entrar la primera vez queda ligado sólo a {nombre}. La
        clave se ve una sola vez, al generarla, y el enlace vence a las 72 horas.
      </p>

      {puedeEditar && (
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            className={input}
            placeholder="Correo del restaurante"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
          />
          <input
            className={input}
            placeholder="Clave (o déjala vacía)"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
          />
          <button className={btn} disabled={busy} onClick={() => void crear()}>
            <UserPlus className="mr-1 inline size-4" /> Generar acceso
          </button>
        </div>
      )}

      {estado === "cargando" && <p className="text-[11px] text-ink/60">Cargando…</p>}
      {estado === "listo" && filas.length === 0 && (
        <p className="text-[11px] text-ink/60">Este local todavía no tiene credenciales.</p>
      )}

      <div className="space-y-1">
        {filas.map((a) => {
          const claveVisible = recien[a.correo.toLowerCase()];
          return (
            <div
              key={a.id}
              className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-ink/15 bg-card px-2 py-1.5"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{a.correo}</span>
                <span className="block truncate font-mono text-[11px] text-ink/60">
                  {claveVisible
                    ? `clave: ${claveVisible}`
                    : a.usado_at
                      ? "ya entró · clave guardada cifrada"
                      : vencida(a)
                        ? "sin usar · enlace vencido"
                        : "sin usar · clave ya entregada"}
                </span>
              </span>

              {claveVisible ? (
                <>
                  <button className={chip} onClick={() => void copiar(a.correo, claveVisible)}>
                    <Copy className="inline size-3.5" /> Copiar enlace
                  </button>
                  <a
                    className={chip}
                    href={whatsapp(a.correo, claveVisible)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Send className="inline size-3.5" /> WhatsApp
                  </a>
                  <a
                    className={chip}
                    href={correoElectronico(a.correo, claveVisible)}
                    title="Enviar credenciales por correo"
                  >
                    <Mail className="inline size-3.5" /> Correo
                  </a>
                </>
              ) : (
                puedeEditar && (
                  <button
                    className={chip}
                    disabled={busy}
                    onClick={() => void generar(a.correo)}
                    title="Genera una clave nueva y reemplaza la anterior"
                  >
                    <RefreshCw className="inline size-3.5" /> Clave nueva
                  </button>
                )
              )}

              {puedeEditar && (
                <button
                  className={chip}
                  disabled={busy}
                  onClick={() => void quitar(a)}
                  aria-label={`Quitar acceso de ${a.correo}`}
                >
                  <Trash2 className="inline size-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
