import { useState, type CSSProperties } from "react";
import { ClipboardList, ShoppingBag, X } from "lucide-react";

import type { AutoservicioState } from "@/hooks/pos/use-autoservicio";
import { formatCountdown, secondsLeft, type AutoservicioLinea } from "@/lib/autoservicio";
import type { CartaTheme } from "@/lib/carta-theme";
import { formatCLP } from "@/lib/pos-data";

/* ================================================================
 * Pantalla del comensal dentro de la carta pública.
 *
 * Flujo: botón «Pedir desde mi mesa» (opcional) → identifica la mesa con
 * el cartel del local → arma el pedido → revisa el detalle → espera el
 * tiempo de confirmación o manda ahora → ve la respuesta del local
 * (aceptado o rechazado) cuando el admin pide visto bueno.
 * ============================================================== */

/** Cómo se ve cada línea ya pedida según su estado. */
function estadoLinea(l: AutoservicioLinea, necesitaVisto: boolean): string {
  if (l.approval === "rechazado")
    return l.rejectReason
      ? `No se pudo preparar · ${l.rejectReason}`
      : "No se pudo preparar, consulta en el local";
  if (l.sent) return "Ya está en cocina 👨‍🍳";
  if (l.approval === "pendiente") return "Esperando confirmación del local ⏳";
  if (l.approval === "aceptado") return "Aceptado ✅ el garzón va a cobrar 💳";
  const faltan = secondsLeft(l.holdUntil);
  if (faltan > 0) return `Puedes arrepentirte · ${formatCountdown(faltan)}`;
  return necesitaVisto ? "Enviado al local" : "Ya está en cocina 👨‍🍳";
}

export function CartaAutoservicio({
  theme,
  estado,
  cornerClass,
  brandSoft,
}: {
  theme: CartaTheme;
  estado: AutoservicioState;
  cornerClass: string;
  brandSoft?: CSSProperties | undefined;
}) {
  const [abierto, setAbierto] = useState(false);
  const {
    modo,
    activar,
    registroAbierto,
    abrirRegistro,
    cerrarRegistro,
    mesaBloqueada,
    conBoton,
    necesitaVisto,
    puedeCambiarMesa,
    cambiarMesa,

    nombre,
    setNombre,
    telefono,
    setTelefono,
    registrado,
    errorRegistro,
    guardarRegistro,
    editarRegistro,
    mesas,
    mesa,
    mesaActual,
    elegirMesa,
    carrito,
    quitar,
    lineas,
    estadoPedido,
    enEspera,
    porConfirmar,
    rechazadas,
    restante,
    totalCarrito,
    totalPedido,
    unidadesCarrito,
    aviso,
    enviando,
    revisando,
    revisar,
    cerrarRevision,
    mandar,
    cancelar,
    mandarYa,
    minutos,
  } = estado;

  const pedidos = lineas.length;
  const cartel = (theme.selfservice_sign || "").trim();

  return (
    <>
      {/* Paso 0 · botón opcional para entrar al autoservicio */}
      {conBoton && !modo && (
        <section
          style={brandSoft}
          className={`mt-6 border-2 border-ink bg-card p-4 text-center ${cornerClass}`}
        >
          <h2 className="font-display text-base font-bold">
            {theme.selfservice_title || "Pide desde tu mesa"}
          </h2>
          {theme.selfservice_note && (
            <p className="mt-1 text-xs text-ink/60">{theme.selfservice_note}</p>
          )}
          <button
            type="button"
            onClick={activar}
            className="mt-3 rounded-xl border-2 border-ink bg-lime px-5 py-2.5 text-sm font-bold text-lime-foreground transition hover:-translate-y-px"
          >
            <ShoppingBag className="mr-1.5 inline size-4" /> Pedir desde mi mesa
          </button>
          <p className="mt-2 text-[11px] text-ink/50">
            También puedes llamar a un garzón cuando quieras.
          </p>
        </section>
      )}

      {/* Barra flotante mientras no ha completado sus datos: acompaña la carta */}
      {modo && !registrado && !registroAbierto && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-ink bg-card/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <p className="min-w-0 flex-1 text-[11px] text-ink/60">
              Completa tu nombre y tu mesa para pedir desde el teléfono.
            </p>
            <button
              type="button"
              onClick={abrirRegistro}
              className="rounded-xl border-2 border-ink bg-lime px-4 py-2.5 text-sm font-bold text-lime-foreground"
            >
              <ShoppingBag className="mr-1.5 inline size-4" /> Pedir desde mi mesa
            </button>
          </div>
        </div>
      )}

      {/* Paso 1 · registro obligatorio en ventana flotante: nombre y mesa */}
      {modo && !registrado && registroAbierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="autoservicio-mesa"
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6"
          onClick={cerrarRegistro}
        >
          <section
            onClick={(e) => e.stopPropagation()}
            style={brandSoft}
            className="max-h-[85vh] w-full max-w-lg overflow-auto rounded-t-2xl border-2 border-ink bg-card p-4 sm:rounded-2xl"
          >
            <div className="flex items-center gap-2">
              <h2 id="autoservicio-mesa" className="font-display text-base font-bold">
                {theme.selfservice_title || "Pide desde tu mesa"}
              </h2>
              <button
                type="button"
                onClick={cerrarRegistro}
                aria-label="Seguir viendo la carta"
                className="ml-auto rounded-full p-1 text-ink/50 hover:bg-ink/10"
              >
                <X className="size-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-ink/60">
              Completa tus datos para poder pedir. Puedes corregirlos antes de confirmar.
            </p>
            {cartel && (
              <p className="mt-2 rounded-xl border-2 border-dashed border-ink/40 px-3 py-2 text-xs font-semibold">
                Busca el cartel de tu mesa: «{cartel}». El número del cartel es el que debes tocar
                aquí abajo.
              </p>
            )}

            <label className="mt-3 block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
              Tu nombre *
              <input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                maxLength={40}
                placeholder="Ej: Ines"
                className="mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
              />
            </label>
            <label className="mt-3 block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
              Teléfono (opcional)
              <input
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                maxLength={20}
                inputMode="tel"
                placeholder="+56 9 ..."
                className="mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
              />
            </label>

            <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
              ¿En qué mesa estás? *
            </p>
            {mesas.length === 0 ? (
              <p className="mt-2 text-xs text-ink/55">
                Por ahora no hay mesas disponibles para pedir solo. Llama a un garzón 🛎️
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {mesas.map((m) => {
                  const elegida = m.code.toUpperCase() === mesa.toUpperCase();
                  const tomada = mesaBloqueada(m.code);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={elegida}
                      disabled={tomada}
                      title={tomada ? "Mesa ocupada por otra persona" : undefined}
                      onClick={() => elegirMesa(m.code)}
                      className={`rounded-xl border-2 border-ink px-3 py-2 text-left text-sm font-semibold transition ${
                        tomada
                          ? "cursor-not-allowed bg-ink/10 opacity-50"
                          : elegida
                            ? "bg-lime text-lime-foreground hover:-translate-y-px"
                            : "bg-canvas hover:-translate-y-px hover:bg-butter/50"
                      }`}
                    >
                      <span className="block font-display text-base leading-none">{m.tag}</span>
                      <span className="text-[10px] font-normal opacity-70">
                        Mesa {m.code}
                        {m.sectionName ? ` · ${m.sectionName}` : ""}
                        {tomada ? " · ocupada 🔒" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {errorRegistro && (
              <p role="alert" className="mt-3 text-xs font-semibold text-coral">
                {errorRegistro}
              </p>
            )}
            <button
              type="button"
              onClick={() => guardarRegistro()}
              className="mt-3 w-full rounded-xl border-2 border-ink bg-lime py-2.5 text-sm font-bold text-lime-foreground"
            >
              Continuar y ver la carta
            </button>
            <button
              type="button"
              onClick={cerrarRegistro}
              className="mt-2 w-full rounded-xl border-2 border-ink bg-canvas py-2 text-xs font-semibold"
            >
              Seguir mirando la carta
            </button>
          </section>
        </div>
      )}

      {/* Barra fija: resumen de lo que lleva */}
      {modo && registrado && mesa && (
        <>
          <div className="h-24" aria-hidden />
          {/* Panel flotante de estado: lo mismo que ven cocina, garzón y caja */}
          {estadoPedido && estadoPedido.estado !== "sin_pedido" && (
            <button
              type="button"
              onClick={() => setAbierto(true)}
              className={`fixed inset-x-3 bottom-24 z-40 flex items-center gap-3 rounded-2xl border-2 border-ink px-4 py-3 text-left shadow-lg sm:inset-x-auto sm:right-6 sm:w-96 ${
                estadoPedido.estado === "por_cobrar"
                  ? "bg-butter"
                  : estadoPedido.estado === "preparando"
                    ? "bg-lime text-lime-foreground"
                    : estadoPedido.estado === "rechazado"
                      ? "bg-coral text-coral-foreground"
                      : "bg-card"
              }`}
              aria-live="polite"
            >
              <span className="text-xl" aria-hidden>
                {estadoPedido.estado === "esperando"
                  ? "⏳"
                  : estadoPedido.estado === "por_cobrar"
                    ? "💳"
                    : estadoPedido.estado === "preparando"
                      ? "👨‍🍳"
                      : estadoPedido.estado === "rechazado"
                        ? "⚠️"
                        : "✅"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-sm font-bold">
                  Estado de tu pedido · {formatCLP(estadoPedido.total)}
                </span>
                <span className="block text-[11px] leading-snug">{estadoPedido.mensaje}</span>
              </span>
              <span className="text-[11px] font-semibold underline">Ver detalle</span>
            </button>
          )}
          <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-ink bg-card/95 px-4 py-3 backdrop-blur sm:px-6">
            <div className="mx-auto flex max-w-5xl items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-bold">
                  {mesaActual?.tag || `Mesa ${mesa}`}
                  {unidadesCarrito > 0 && (
                    <span className="ml-2 text-xs font-semibold text-ink/60">
                      {unidadesCarrito} por mandar · {formatCLP(totalCarrito)}
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-ink/55">
                  {porConfirmar.length > 0
                    ? "Esperando confirmación del local ⏳"
                    : enEspera.length > 0
                      ? `Sale a cocina en ${formatCountdown(restante)} ⏱️`
                      : pedidos > 0
                        ? `${pedidos} plato(s) pedidos · ${formatCLP(totalPedido)}`
                        : "Toca «Agregar» en los platos que quieras"}
                </p>
              </div>
              {carrito.length > 0 ? (
                <button
                  type="button"
                  onClick={revisar}
                  className="rounded-xl border-2 border-ink bg-lime px-4 py-2.5 text-sm font-bold text-lime-foreground"
                >
                  Revisar pedido
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAbierto(true)}
                  className="rounded-xl border-2 border-ink bg-butter px-4 py-2.5 text-sm font-bold"
                >
                  Ver mi cuenta
                </button>
              )}
              <button
                type="button"
                onClick={() => setAbierto(true)}
                aria-label="Ver mi cuenta"
                className="rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-sm font-bold"
              >
                <ClipboardList className="size-4" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Paso 2 · detalle de lo que está pidiendo, antes de mandarlo */}
      {revisando && registrado && mesa && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Revisa tu pedido"
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6"
          onClick={cerrarRevision}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] w-full max-w-lg overflow-auto rounded-t-2xl border-2 border-ink bg-card p-4 sm:rounded-2xl"
          >
            <div className="mb-3 flex items-center gap-2">
              <h2 className="font-display text-lg font-bold">
                Revisa tu pedido · {nombre} · {mesaActual?.tag || `Mesa ${mesa}`}
              </h2>
              <button
                type="button"
                onClick={cerrarRevision}
                aria-label="Cerrar"
                className="ml-auto rounded-full p-1 text-ink/50 hover:bg-ink/10"
              >
                <X className="size-5" />
              </button>
            </div>

            <ul className="space-y-1.5">
              {carrito.map((l) => (
                <li
                  key={l.item.id}
                  className="flex items-center gap-2 rounded-xl border-2 border-ink/20 bg-canvas px-3 py-2 text-sm"
                >
                  <span className="min-w-0 flex-1">
                    {l.item.name} <span className="text-ink/50">x{l.qty}</span>
                  </span>
                  <span className="font-semibold">{formatCLP(l.item.price * l.qty)}</span>
                  <button
                    type="button"
                    onClick={() => quitar(l.item.id)}
                    aria-label={`Quitar ${l.item.name}`}
                    className="rounded-lg border-2 border-ink bg-card px-2 py-0.5 text-xs font-bold"
                  >
                    −
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-3 flex items-center justify-between rounded-xl border-2 border-ink bg-butter/40 px-3 py-2">
              <span className="text-sm font-semibold">Total</span>
              <span className="font-display text-base font-bold">{formatCLP(totalCarrito)}</span>
            </div>

            <p className="mt-3 rounded-xl border-2 border-dashed border-ink/40 px-3 py-2 text-xs text-ink/65">
              {necesitaVisto
                ? "El local revisa tu pedido y te avisa aquí mismo cuando lo acepte."
                : minutos > 0
                  ? `Tienes ${minutos} minuto(s) para cambiar de opinión antes de que salga a cocina.`
                  : "Tu pedido saldrá a cocina de inmediato."}
            </p>

            <button
              type="button"
              onClick={() => editarRegistro()}
              className="mt-3 w-full rounded-xl border-2 border-ink bg-canvas py-2 text-xs font-semibold"
            >
              Corregir nombre, teléfono o mesa
            </button>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={enviando}
                onClick={() => void mandar(false)}
                className="rounded-xl border-2 border-ink bg-lime py-2.5 text-sm font-bold text-lime-foreground disabled:opacity-60"
              >
                {enviando
                  ? "Enviando…"
                  : necesitaVisto
                    ? "Enviar para confirmación"
                    : minutos > 0
                      ? `Confirmar (${minutos} min para arrepentirse)`
                      : "Confirmar pedido"}
              </button>
              <button
                type="button"
                disabled={enviando}
                onClick={() => void mandar(true)}
                className="rounded-xl border-2 border-ink bg-ink py-2.5 text-sm font-bold text-canvas disabled:opacity-60"
              >
                Enviar ahora
              </button>
            </div>
            {aviso && <p className="mt-3 text-xs font-semibold text-coral">{aviso}</p>}
          </div>
        </div>
      )}

      {/* Cuenta del comensal */}
      {abierto && mesa && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mi cuenta"
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6"
          onClick={() => setAbierto(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] w-full max-w-lg overflow-auto rounded-t-2xl border-2 border-ink bg-card p-4 sm:rounded-2xl"
          >
            <div className="mb-3 flex items-center gap-2">
              <h2 className="font-display text-lg font-bold">
                {mesaActual?.tag || `Mesa ${mesa}`} · mi cuenta
              </h2>
              <button
                type="button"
                onClick={() => setAbierto(false)}
                aria-label="Cerrar"
                className="ml-auto rounded-full p-1 text-ink/50 hover:bg-ink/10"
              >
                <X className="size-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setAbierto(false);
                editarRegistro();
              }}
              className="mb-3 w-full rounded-xl border-2 border-ink bg-canvas py-2 text-xs font-semibold"
            >
              Corregir mis datos ({nombre || "sin nombre"} · {mesaActual?.tag || `Mesa ${mesa}`})
            </button>

            {puedeCambiarMesa && (
              <button
                type="button"
                onClick={() => {
                  cambiarMesa();
                  setAbierto(false);
                }}
                className="mb-3 w-full rounded-xl border-2 border-ink bg-canvas py-2 text-xs font-semibold"
              >
                Estoy en otra mesa · cambiar
              </button>
            )}

            {carrito.length > 0 && (
              <section className="mb-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                  Por mandar
                </p>
                <ul className="mt-2 space-y-1.5">
                  {carrito.map((l) => (
                    <li
                      key={l.item.id}
                      className="flex items-center gap-2 rounded-xl border-2 border-ink/20 bg-canvas px-3 py-2 text-sm"
                    >
                      <span className="min-w-0 flex-1">
                        {l.item.name} <span className="text-ink/50">x{l.qty}</span>
                      </span>
                      <span className="font-semibold">{formatCLP(l.item.price * l.qty)}</span>
                      <button
                        type="button"
                        onClick={() => quitar(l.item.id)}
                        aria-label={`Quitar ${l.item.name}`}
                        className="rounded-lg border-2 border-ink bg-card px-2 py-0.5 text-xs font-bold"
                      >
                        −
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    setAbierto(false);
                    revisar();
                  }}
                  className="mt-2 w-full rounded-xl border-2 border-ink bg-lime py-2.5 text-sm font-bold text-lime-foreground"
                >
                  Revisar pedido · {formatCLP(totalCarrito)}
                </button>
              </section>
            )}

            {estadoPedido && estadoPedido.estado !== "sin_pedido" && (
              <p className="mb-3 rounded-xl border-2 border-ink bg-butter/50 px-3 py-2 text-xs font-semibold">
                {estadoPedido.mensaje}
              </p>
            )}
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
              Ya pedido
            </p>
            {lineas.length === 0 ? (
              <p className="mt-2 text-xs text-ink/55">Todavía no has pedido nada.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {lineas.map((l) => {
                  const faltan =
                    l.sent || l.approval === "rechazado" ? 0 : secondsLeft(l.holdUntil);
                  const sePuedeQuitar = faltan > 0 && l.approval !== "aceptado";
                  return (
                    <li
                      key={l.id}
                      className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm ${
                        l.approval === "rechazado"
                          ? "border-coral bg-coral/15"
                          : "border-ink/20 bg-canvas"
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        {l.name} <span className="text-ink/50">x{l.qty}</span>
                        <span className="block text-[11px] text-ink/55">
                          {estadoLinea(l, necesitaVisto)}
                        </span>
                      </span>
                      <span className="font-semibold">{formatCLP(l.unitPrice * l.qty)}</span>
                      {sePuedeQuitar && (
                        <button
                          type="button"
                          onClick={() => void cancelar(l.id)}
                          className="rounded-lg border-2 border-ink bg-coral px-2 py-1 text-[11px] font-bold text-coral-foreground"
                        >
                          Quitar
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {porConfirmar.length > 0 && (
              <p className="mt-3 rounded-xl border-2 border-dashed border-ink/40 px-3 py-2 text-xs">
                {porConfirmar.length} plato(s) esperando que el local confirme. Te avisamos en esta
                misma pantalla ⏳
              </p>
            )}
            {rechazadas.length > 0 && (
              <p className="mt-2 rounded-xl border-2 border-coral px-3 py-2 text-xs font-semibold text-coral">
                {rechazadas.length} plato(s) no se pudieron preparar. Consulta con el personal.
              </p>
            )}

            <div className="mt-3 flex items-center justify-between rounded-xl border-2 border-ink bg-butter/40 px-3 py-2">
              <span className="text-sm font-semibold">Total pedido</span>
              <span className="font-display text-base font-bold">{formatCLP(totalPedido)}</span>
            </div>

            {enEspera.length > 0 && porConfirmar.length === 0 && (
              <button
                type="button"
                disabled={enviando}
                onClick={() => void mandarYa()}
                className="mt-3 w-full rounded-xl border-2 border-ink bg-ink py-2.5 text-sm font-bold text-canvas disabled:opacity-60"
              >
                Mandar ya a cocina · {formatCountdown(restante)}
              </button>
            )}

            {aviso && <p className="mt-3 text-xs font-semibold text-coral">{aviso}</p>}
          </div>
        </div>
      )}
    </>
  );
}
