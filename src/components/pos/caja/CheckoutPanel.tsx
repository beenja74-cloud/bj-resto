import { useState } from "react";
import { Field, inputCls } from "@/components/pos/Field";
import { BusyButton } from "@/components/pos/Loaders";
import { SplitPayments } from "@/components/pos/SplitPayments";
import type { CheckoutState } from "@/hooks/use-checkout";
import { METHOD_LABEL, PAY_METHODS, newCharge, type PayMethod } from "@/lib/billing";
import type { CashSession } from "@/lib/cash";
import { clockLabel, formatCLP, lineTotal } from "@/lib/pos-data";
import { STATUS_LABEL } from "@/lib/pos-terminals";
import { printReceipt } from "@/lib/receipt";

interface Props {
  checkout: CheckoutState;
  openSession: CashSession | null;
  open: boolean;
  onClose: () => void;
}

/** Panel lateral de cobro: consumo, sub-cuentas, propina, pago mixto y vuelto. */
export function CheckoutPanel({ checkout: c, openSession, open, onClose }: Props) {
  const { table, order, totals } = c;
  // Voucher que dicta la máquina cuando el cajero confirma a mano.
  const [authCode, setAuthCode] = useState("");

  return (
    <aside
      className={`caja-panel ${
        open ? "flex" : "hidden"
      } fixed inset-0 z-50 w-full shrink-0 flex-col overflow-auto border-t-2 border-ink bg-card lg:static lg:z-auto lg:flex lg:w-[420px] lg:border-l-2 lg:border-t-0`}
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b-2 border-ink bg-card px-4 py-2.5">
        <div className="min-w-0">
          <p className="font-display text-sm font-semibold">
            {table ? `Cuenta mesa ${table.code}` : "Sin mesa seleccionada"}
          </p>
          <p className="text-[11px] text-ink/50">
            {order?.ticket ?? "—"}
            {c.waiterName ? ` · garzón ${c.waiterName}` : ""}
            {table?.guests ? ` · ${table.guests} comensal(es)` : ""}
          </p>
        </div>
        <button
          onClick={onClose}
          className="shrink-0 rounded-lg border-2 border-ink bg-canvas px-2 py-0.5 text-sm font-bold lg:hidden"
          aria-label="Cerrar panel de cobro"
        >
          ×
        </button>
      </div>

      {(c.crossCharge || (!c.waiterName && c.order)) && (
        <div className="space-y-2 border-b-2 border-ink bg-butter px-4 py-2.5">
          <p className="text-sm font-semibold">
            {c.waiterName
              ? `Mesa atendida por ${c.waiterName} · cobra ${c.cashierName ?? "este equipo"}`
              : "Esta mesa no tiene garzón asignado"}
          </p>
          <p className="text-[11px] text-ink/60">
            Puedes registrar la propina igual. Queda registrado quién cobró y su destino.
          </p>
          <p className="pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
            Destino de la propina
          </p>
          <div className="flex flex-wrap gap-2">
            {(c.waiterName
              ? ([
                  { key: "garzon", label: `Para ${c.waiterName}` },
                  { key: "cajero", label: `Para ${c.cashierName ?? "cajero"}` },
                  { key: "mitad", label: "Mitad y mitad" },
                ] as const)
              : ([
                  { key: "cajero", label: `Para ${c.cashierName ?? "cajero"}` },
                  { key: "sin_asignar", label: "Sin asignar" },
                ] as const)
            ).map((o) => (
              <button
                key={o.key}
                type="button"
                aria-pressed={c.tipTo === o.key}
                onClick={() => c.setTipTo(o.key)}
                className={`rounded-lg border-2 border-ink px-2.5 py-1 text-[11px] font-semibold ${
                  c.tipTo === o.key ? "bg-ink text-canvas" : "bg-canvas"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-ink/60">
            El cajero queda registrado como quien cobra, independiente del destinatario elegido.
          </p>
          {c.totals.propina > 0 && !c.tipTo && (
            <p className="text-[11px] font-semibold text-coral">
              Elige el destino de la propina antes de cobrar.
            </p>
          )}
        </div>
      )}

      <div className="space-y-2 border-b-2 border-ink px-4 py-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
          Detalle de lo consumido
        </p>
        {order?.lines.length ? (
          order.lines.map((l) => (
            <div key={l.id} className="flex items-start justify-between gap-2 text-sm">
              <span>
                {l.qty}× {l.name}
                <span className="block text-[10px] text-ink/50">
                  {[
                    l.modifiers.map((m) => m.name).join(", "),
                    l.seat ? `comensal ${l.seat}` : "",
                    clockLabel(l.createdAt),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="font-display font-semibold">{formatCLP(lineTotal(l))}</span>
            </div>
          ))
        ) : (
          <p className="text-sm text-ink/50">Sin consumo registrado.</p>
        )}
        <div className="grid grid-cols-2 gap-2 pt-2">
          <button
            disabled={!order}
            onClick={() => printReceipt(c.baseReceipt("precuenta"))}
            className="rounded-lg border-2 border-ink bg-canvas py-2 text-xs font-semibold disabled:opacity-40"
          >
            Imprimir precuenta
          </button>
          <button
            disabled={!order}
            onClick={() => printReceipt(c.baseReceipt("detalle"))}
            className="rounded-lg border-2 border-ink bg-canvas py-2 text-xs font-semibold disabled:opacity-40"
          >
            Imprimir detalle
          </button>
        </div>
      </div>

      <div className="border-b-2 border-ink px-4 py-2.5">
        <SplitPayments
          lines={c.splitLines}
          subtotal={totals.subtotal}
          total={totals.total}
          formatMoney={formatCLP}
          state={c.split}
          onChange={c.setSplit}
          disabled={!order || c.subtotal === 0}
          onPrintGroup={c.printGroup}
        />
      </div>

      <div className="space-y-3 px-4 py-2.5">
        <div className="flex items-center justify-between text-sm">
          <span>Subtotal</span>
          <span className="font-display font-semibold">{formatCLP(totals.subtotal)}</span>
        </div>

        {/* Descuento */}
        <div className="flex items-end gap-2">
          <Field label="Descuento">
            <div className="flex gap-1">
              {(["monto", "porcentaje"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => c.setDiscountMode(m)}
                  className={`rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold ${
                    c.discountMode === m ? "bg-ink text-canvas" : "bg-canvas"
                  }`}
                >
                  {m === "monto" ? "$" : "%"}
                </button>
              ))}
            </div>
          </Field>
          <input
            type="number"
            min={0}
            value={c.discountValue || ""}
            onChange={(e) => c.setDiscountValue(Number(e.target.value))}
            className={`${inputCls} w-24`}
          />
          <span className="ml-auto font-display text-sm font-semibold">
            −{formatCLP(totals.descuento)}
          </span>
        </div>

        <details className="rounded-lg border border-ink/30">
          <summary className="cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold">
            <span>Regalos y fidelización</span>
            <span className="float-right text-[10px] font-medium uppercase tracking-wide text-ink/45">
              Opcional
            </span>
          </summary>
          <div className="space-y-2 border-t border-ink/15 px-2.5 py-2">
            {/* Regalo de la carta (rasca-y-gana) */}
            <div className="space-y-1 rounded-lg border border-dashed border-ink/40 px-2.5 py-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                Regalo de la carta
              </p>
              <div className="flex items-center gap-2">
                <input
                  value={c.couponInput}
                  onChange={(e) => c.setCouponInput(e.target.value.toUpperCase().slice(0, 24))}
                  placeholder="BJ-7K3Q2"
                  aria-label="Código del regalo"
                  className={`${inputCls} flex-1 font-mono tracking-[0.14em]`}
                />
                <BusyButton
                  busyLabel="Validando…"
                  disabled={!c.couponInput.trim() || c.couponBusy}
                  onClick={() => void c.validarCupon()}
                  className="rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-xs font-semibold disabled:opacity-40"
                >
                  Validar
                </BusyButton>
              </div>
              {c.coupon ? (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold">
                    ✔ {c.coupon.premio || "Regalo válido"}
                    {c.coupon.descuento > 0 ? ` · −${formatCLP(c.coupon.descuento)}` : ""}
                    {c.coupon.mesa ? ` · mesa ${c.coupon.mesa}` : ""}
                  </span>
                  <button
                    onClick={c.quitarCupon}
                    className="rounded-lg border-2 border-ink bg-canvas px-2 py-0.5 font-semibold"
                  >
                    Quitar
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-ink/45">
                  Escribe el código que muestra el cliente: se marca como usado al cobrar.
                </p>
              )}
            </div>

            {/* Tarjeta de fidelización del cliente */}
            {c.fidelidad?.activo !== false && (
              <div className="space-y-1 rounded-lg border border-dashed border-ink/40 px-2.5 py-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                  Tarjeta de fidelización
                </p>
                <div className="flex items-center gap-2">
                  <input
                    value={c.clienteTel}
                    onChange={(e) => c.setClienteTel(e.target.value.slice(0, 20))}
                    placeholder="Teléfono"
                    inputMode="tel"
                    aria-label="Teléfono del cliente"
                    className={`${inputCls} flex-1`}
                  />
                  <BusyButton
                    busyLabel="Buscando…"
                    disabled={!c.clienteTel.trim() || c.clienteBusy}
                    onClick={() => void c.buscarCliente()}
                    className="rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-xs font-semibold disabled:opacity-40"
                  >
                    Buscar
                  </BusyButton>
                </div>
                {c.cliente ? (
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold">
                      ✔ {c.cliente.nombre || "Cliente"} · {c.cliente.sellos} de{" "}
                      {c.fidelidad?.meta ?? 10} sellos
                      {c.fidelidad && c.cliente.sellos >= c.fidelidad.meta
                        ? ` · premio listo (${c.fidelidad.premio || "premio"})`
                        : ""}
                    </span>
                    <button
                      onClick={c.quitarCliente}
                      className="rounded-lg border-2 border-ink bg-canvas px-2 py-0.5 font-semibold"
                    >
                      Quitar
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <input
                        value={c.clienteNombre}
                        onChange={(e) => c.setClienteNombre(e.target.value.slice(0, 60))}
                        placeholder="Nombre"
                        aria-label="Nombre del cliente"
                        className={`${inputCls} flex-1`}
                      />
                      <input
                        value={c.clienteEmail}
                        onChange={(e) => c.setClienteEmail(e.target.value.slice(0, 90))}
                        placeholder="Correo"
                        inputMode="email"
                        aria-label="Correo del cliente"
                        className={`${inputCls} flex-1`}
                      />
                      <BusyButton
                        busyLabel="Guardando…"
                        disabled={
                          !c.clienteTel.trim() ||
                          c.clienteBusy ||
                          (!c.consentimientoFidelidad && !c.consentimientoConcurso)
                        }
                        onClick={() => void c.registrarCliente()}
                        className="rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-xs font-semibold disabled:opacity-40"
                      >
                        Registrar
                      </BusyButton>
                    </div>
                    <div className="space-y-1 rounded-lg border border-ink/20 bg-butter/20 p-2 text-[11px]">
                      <p className="font-semibold">Aviso al cliente</p>
                      <p className="text-ink/65">
                        Guardaremos sólo los datos necesarios para la finalidad que el cliente
                        acepte. Puede pedir acceso, corrección, oposición o eliminación al
                        restaurante.
                      </p>
                      <label className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={c.consentimientoFidelidad}
                          onChange={(e) => c.setConsentimientoFidelidad(e.target.checked)}
                          className="mt-0.5 size-3.5 accent-current"
                        />
                        <span>
                          Acepta guardar sus datos para fidelización: cada boleta pagada suma un
                          sello; al llegar a {c.fidelidad?.meta ?? 10}, obtiene{" "}
                          {c.fidelidad?.premio || "el premio del local"}.
                        </span>
                      </label>
                      <label className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={c.consentimientoConcurso}
                          onChange={(e) => c.setConsentimientoConcurso(e.target.checked)}
                          className="mt-0.5 size-3.5 accent-current"
                        />
                        <span>
                          Acepta participar en concursos o sorteos. Para el sorteo se utilizará y
                          conservará su nombre mientras dure esa finalidad; participar es opcional.
                        </span>
                      </label>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </details>

        {/* Propina */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-sm">Propina</span>
            {[0, 10, 15, 20].map((t) => (
              <button
                key={t}
                onClick={() => {
                  c.setTipMode("porcentaje");
                  c.setTipValue(t);
                }}
                className={`rounded-lg border-2 border-ink px-2.5 py-1 text-xs font-semibold ${
                  c.tipMode === "porcentaje" && c.tipValue === t
                    ? "bg-ink text-canvas"
                    : "bg-canvas"
                }`}
              >
                {t}%
              </button>
            ))}
            <span className="ml-auto font-display text-sm font-semibold">
              {formatCLP(totals.propina)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => c.setTipMode("monto")}
              className={`rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold ${
                c.tipMode === "monto" ? "bg-butter" : "bg-canvas"
              }`}
            >
              Propina en $
            </button>
            <input
              type="number"
              min={0}
              value={c.tipMode === "monto" ? c.tipValue || "" : ""}
              onFocus={() => c.setTipMode("monto")}
              onChange={(e) => c.setTipValue(Number(e.target.value))}
              placeholder="Monto exacto"
              className={`${inputCls} w-32`}
            />
          </div>
        </div>

        {/* División de la cuenta */}
        <div className="flex items-center gap-2">
          <span className="text-sm">Dividir en</span>
          <button
            onClick={() => c.setSplits((s) => Math.max(1, s - 1))}
            className="size-7 rounded-lg border-2 border-ink bg-canvas text-sm font-bold"
          >
            −
          </button>
          <span className="w-6 text-center font-display text-sm font-bold">{c.splits}</span>
          <button
            onClick={() => c.setSplits((s) => s + 1)}
            className="size-7 rounded-lg border-2 border-ink bg-canvas text-sm font-bold"
          >
            +
          </button>
          <span className="ml-auto text-xs text-ink/60">{formatCLP(totals.porPersona)} c/u</span>
        </div>

        <div className="pop flex items-center justify-between rounded-xl border-2 border-ink bg-ink p-3 text-canvas">
          <span className="text-sm font-semibold">Total</span>
          <span className="font-display text-xl font-bold">{formatCLP(totals.total)}</span>
        </div>

        {/* Pago mixto (o resumen de sub-cuentas si el segmentado está activo) */}
        <div className="space-y-2 rounded-lg border-2 border-ink bg-canvas p-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
              {c.split.enabled ? "Cobrado por comensal" : "Medios de pago"}
            </p>
            <span
              className={`rounded-lg border-2 border-ink px-2 py-0.5 text-[11px] font-bold ${
                c.pendiente === 0 ? "bg-lime text-lime-foreground" : "bg-butter"
              }`}
            >
              {c.pendiente === 0
                ? "Cuadrado"
                : c.pendiente > 0
                  ? `Faltan ${formatCLP(c.pendiente)}`
                  : `Sobran ${formatCLP(-c.pendiente)}`}
            </span>
          </div>
          {c.split.enabled ? (
            <>
              {c.split.groups.filter((g) => g.paid).length === 0 ? (
                <p className="text-[11px] text-ink/60">
                  Cobra cada comensal arriba: aquí se va sumando en tiempo real.
                </p>
              ) : (
                c.split.groups
                  .filter((g) => g.paid && g.paid.amount > 0)
                  .map((g) => (
                    <div key={g.id} className="flex items-center justify-between text-xs">
                      <span className="font-semibold">
                        {g.name}{" "}
                        <span className="text-ink/55">· {METHOD_LABEL[g.paid!.method]}</span>
                      </span>
                      <span className="font-display font-bold">{formatCLP(g.paid!.amount)}</span>
                    </div>
                  ))
              )}
              {PAY_METHODS.map((m) => {
                const sum = c.splitCharges
                  .filter((x) => x.method === m)
                  .reduce((a, x) => a + x.amount, 0);
                return sum > 0 ? (
                  <div
                    key={m}
                    className="flex items-center justify-between border-t border-ink/15 pt-1 text-[11px] text-ink/70"
                  >
                    <span>Total {METHOD_LABEL[m]}</span>
                    <span className="font-display font-semibold">{formatCLP(sum)}</span>
                  </div>
                ) : null;
              })}
              {c.splitSinAsignar > 0 && (
                <p className="text-[11px] font-semibold text-ink/70">
                  Sin repartir: {formatCLP(c.splitSinAsignar)}
                </p>
              )}
            </>
          ) : (
            <>
              {c.charges.map((ch, i) => (
                <div
                  key={ch.id}
                  className="space-y-2 rounded-lg border border-ink/15 bg-card/60 p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                      Método de pago
                    </span>
                    {c.charges.length > 1 && (
                      <button
                        type="button"
                        onClick={() => c.setCharges((prev) => prev.filter((x) => x.id !== ch.id))}
                        className="size-7 rounded-lg border-2 border-ink bg-coral text-xs font-bold text-coral-foreground"
                        title="Quitar medio de pago"
                        aria-label={`Quitar ${METHOD_LABEL[ch.method]}`}
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <div
                    role="group"
                    aria-label="Cambiar método de pago"
                    className="grid grid-cols-3 gap-1 rounded-lg border-2 border-ink p-1"
                  >
                    {PAY_METHODS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={ch.method === m}
                        onClick={() =>
                          c.setCharges((prev) =>
                            prev.map((x) => (x.id === ch.id ? { ...x, method: m } : x)),
                          )
                        }
                        className={`rounded-md px-1 py-2 text-[10px] font-bold leading-tight sm:text-[11px] ${
                          ch.method === m ? "bg-ink text-canvas" : "bg-canvas"
                        }`}
                      >
                        {METHOD_LABEL[m]}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      value={ch.amount || ""}
                      onChange={(e) =>
                        c.setCharges((prev) =>
                          prev.map((x) =>
                            x.id === ch.id ? { ...x, amount: Number(e.target.value) } : x,
                          ),
                        )
                      }
                      aria-label={`Monto en ${METHOD_LABEL[ch.method]}`}
                      className={`${inputCls} min-w-0 flex-1`}
                    />
                    {i === c.charges.length - 1 && c.pendiente !== 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          c.setCharges((prev) =>
                            prev.map((x) =>
                              x.id === ch.id
                                ? { ...x, amount: Math.max(0, x.amount + c.pendiente) }
                                : x,
                            ),
                          )
                        }
                        className="rounded-lg border-2 border-ink bg-butter px-2 py-2 text-[11px] font-semibold"
                        title="Asignar el resto a este medio"
                      >
                        Resto
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button
                onClick={() =>
                  c.setCharges((prev) => [...prev, newCharge("efectivo", Math.max(0, c.pendiente))])
                }
                className="w-full rounded-lg border-2 border-dashed border-ink/50 py-1.5 text-[11px] font-semibold"
              >
                + Agregar otro medio de pago
              </button>
            </>
          )}
          {c.efectivo > 0 && (
            <div className="space-y-3 rounded-xl border-2 border-ink bg-butter/40 p-3">
              <div>
                <p className="text-sm font-semibold">Calculadora de vuelto</p>
                <p className="text-[11px] text-ink/60">
                  Indica cuánto entrega el cliente. El medio efectivo ya suma{" "}
                  {formatCLP(c.efectivo)}.
                </p>
              </div>
              <div className="grid grid-cols-[1fr_auto] items-end gap-3">
                <Field label="Cliente entrega">
                  <input
                    type="number"
                    min={0}
                    value={c.received || ""}
                    onChange={(e) => c.setReceived(Number(e.target.value))}
                    placeholder="0"
                    className={`${inputCls} w-full`}
                    aria-label="Efectivo entregado por el cliente"
                  />
                </Field>
                <div className="min-w-28 rounded-lg border-2 border-ink bg-card px-3 py-2 text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                    Vuelto
                  </p>
                  <p className="font-display text-lg font-bold">{formatCLP(c.vuelto)}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Máquina de pago (POS): sólo aparece si hay monto electrónico */}
        {c.montoElectronico > 0 && (
          <div className="space-y-2 rounded-lg border-2 border-ink bg-canvas p-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                Cobrar en la máquina
              </p>
              <span className="font-display text-sm font-semibold">
                {formatCLP(c.montoElectronico)}
              </span>
            </div>

            {c.terminals.length === 0 ? (
              <p className="text-[11px] text-ink/60">
                No hay máquinas configuradas. Un administrador las agrega en Panel admin →
                Terminales de pago.
              </p>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <select
                    value={c.terminalId}
                    onChange={(e) => c.setTerminalId(e.target.value)}
                    aria-label="Máquina de pago"
                    className={`${inputCls} flex-1`}
                  >
                    {c.terminals.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {t.mode === "test" ? " · pruebas" : ""}
                      </option>
                    ))}
                  </select>
                  <BusyButton
                    busyLabel="Enviando…"
                    disabled={c.terminalBusy || !c.terminalId}
                    onClick={() => void c.cobrarEnTerminal()}
                    className="rounded-lg border-2 border-ink bg-butter px-3 py-2 text-xs font-semibold disabled:opacity-40"
                  >
                    {c.terminalManual ? "Registrar cobro" : "Enviar a la máquina"}
                  </BusyButton>
                </div>

                {c.terminalIntent ? (
                  <div className="space-y-2 rounded-lg border-2 border-ink bg-card p-2">
                    <p className="text-[11px] font-semibold">
                      {c.terminalIntent.terminalName} · {STATUS_LABEL[c.terminalIntent.status]}
                      {c.terminalIntent.authCode ? ` · voucher ${c.terminalIntent.authCode}` : ""}
                    </p>
                    {c.terminalIntent.message && (
                      <p className="text-[11px] text-ink/60">{c.terminalIntent.message}</p>
                    )}
                    {c.terminalIntent.awaitsConfirmation && (
                      <>
                        <input
                          value={authCode}
                          onChange={(e) => setAuthCode(e.target.value.toUpperCase().slice(0, 20))}
                          placeholder="Código de autorización (opcional)"
                          aria-label="Código de autorización del voucher"
                          className={`${inputCls} w-full font-mono`}
                        />
                        <div className="flex flex-wrap gap-2">
                          <BusyButton
                            busyLabel="Guardando…"
                            disabled={c.terminalBusy}
                            onClick={() => void c.confirmarTerminal("aprobado", authCode)}
                            className="rounded-lg border-2 border-ink bg-lime px-3 py-1.5 text-[11px] font-semibold text-lime-foreground disabled:opacity-40"
                          >
                            Aprobado en la máquina
                          </BusyButton>
                          <BusyButton
                            busyLabel="Guardando…"
                            disabled={c.terminalBusy}
                            onClick={() => void c.confirmarTerminal("rechazado")}
                            className="rounded-lg border-2 border-ink bg-coral px-3 py-1.5 text-[11px] font-semibold text-coral-foreground disabled:opacity-40"
                          >
                            Rechazado
                          </BusyButton>
                          <button
                            onClick={c.olvidarTerminal}
                            className="rounded-lg border-2 border-ink bg-canvas px-3 py-1.5 text-[11px] font-semibold"
                          >
                            Descartar intento
                          </button>
                        </div>
                      </>
                    )}
                    {!c.terminalIntent.awaitsConfirmation &&
                      c.terminalIntent.status !== "aprobado" && (
                        <button
                          onClick={c.olvidarTerminal}
                          className="rounded-lg border-2 border-ink bg-canvas px-3 py-1.5 text-[11px] font-semibold"
                        >
                          Descartar intento
                        </button>
                      )}
                  </div>
                ) : (
                  <p className="text-[11px] text-ink/45">
                    {c.terminalManual
                      ? "Cobra en la máquina y confirma aquí el resultado antes de cerrar la mesa."
                      : "El monto se envía a la máquina elegida; el resultado se registra solo."}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* Sin internet, el POS de tarjeta depende de su propia señal:
            conviene decirlo aquí y no dejarlo a la cola en silencio. */}
        {!c.online && c.electronico && (
          <p className="rounded-xl border-2 border-ink bg-butter px-3 py-2 text-[12px] font-semibold">
            Sin conexión: verifica que el POS de tarjeta tenga señal propia y guarda el comprobante.
            Este cobro queda marcado para revisión manual en el cierre.
          </p>
        )}

        <Field label="Nota del cobro (opcional)">
          <input
            value={c.note}
            onChange={(e) => c.setNote(e.target.value)}
            placeholder="Cortesía, cumpleaños, cuenta empresa…"
            className={inputCls}
          />
        </Field>

        <BusyButton
          busyLabel="Cobrando…"
          disabled={
            !table || c.subtotal === 0 || !openSession || (c.split.enabled && !c.splitListo)
          }
          onClick={c.cobrar}
          className="pop w-full rounded-xl border-2 border-ink bg-coral py-3 text-sm font-semibold text-coral-foreground disabled:opacity-40"
        >
          {!openSession
            ? "Caja cerrada · no se puede cobrar"
            : c.split.enabled
              ? c.splitListo
                ? "Cerrar mesa con pagos segmentados"
                : c.splitSinAsignar > 0
                  ? `Falta repartir ${formatCLP(c.splitSinAsignar)}`
                  : `Falta cobrar ${formatCLP(Math.max(0, c.pendiente))}`
              : "Cobrar y cerrar mesa"}
        </BusyButton>
        {!openSession && (
          <p className="rounded-xl border-2 border-ink bg-coral/25 px-3 py-2 text-[11px] font-semibold">
            La caja está cerrada. Ábrela arriba con el fondo inicial para poder cobrar y que el pago
            quede dentro del corte del turno.
          </p>
        )}
        <div className="h-4 lg:hidden" />
      </div>
    </aside>
  );
}
