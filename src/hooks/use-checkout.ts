import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { marcarCobrado } from "@/lib/autoservicio";

import { useOfflineQueue } from "@/components/pos/OfflineBar";
import type { SplitDisplayLine } from "@/components/pos/SplitPayments";
import { useAuth } from "@/lib/auth-context";
import {
  METHOD_LABEL,
  cashPortion,
  changeDue,
  chargesLabel,
  computeTotals,
  dominantMethod,
  newCharge,
  pendingAmount,
  type BillTotals,
  type Charge,
} from "@/lib/billing";
import { buscarCupon, canjearCupon, type Cupon } from "@/lib/cupones";
import {
  fidelidadConfig,
  guardarCliente,
  listarClientes,
  registrarVisita,
  validarIdentidadCliente,
  type Cliente,
  type FidelidadConfig,
} from "@/lib/fidelidad";
import { EMERGENCY_RECONCILE_MSG, emergencyNeedsReconcile } from "@/lib/emergency";
import { logMoney } from "@/lib/logs";
import { clockLabel, formatCLP, lineTotal, orderTotal, type Payment } from "@/lib/pos-data";
import { printReceipt, receiptDateLabel, type ReceiptData, type ReceiptItem } from "@/lib/receipt";
import {
  allGroupsPaid,
  clearSplit,
  emptySplit,
  groupTotals,
  loadSplit,
  normalizeAssignments,
  saveSplit,
  syncPaidAmounts,
  unassignedSubtotal,
  type SplitState,
} from "@/lib/split-bill";
import {
  STATUS_LABEL,
  isManualConfirm,
  type IntentStatus,
  type PaymentTerminal,
} from "@/lib/pos-terminals";
import { usePos } from "@/store/pos-store";
import { useTerminals } from "@/store/terminals-store";
import type { CashSessionState } from "@/hooks/use-cash-session";

/** Estado y acciones del cobro de una mesa (panel de caja). */
export interface CheckoutState {
  table: ReturnType<typeof usePos.getState>["tables"][number] | undefined;
  order: ReturnType<typeof usePos.getState>["orders"][number] | undefined;
  waiterName: string | null;
  /** ¿La mesa la abrió otro garzón y la está cobrando quien tiene la caja? */
  crossCharge: boolean;
  cashierName: string | null;
  /** A quién se le acredita la propina cuando el cobro es cruzado. */
  tipTo: "garzon" | "cajero" | "mitad" | null;
  setTipTo: (v: "garzon" | "cajero" | "mitad") => void;
  subtotal: number;
  totals: BillTotals;
  pendiente: number;
  efectivo: number;
  vuelto: number;
  online: boolean;
  /** ¿Hay algún tramo con tarjeta o transferencia? */
  electronico: boolean;
  splits: number;
  setSplits: (fn: (n: number) => number) => void;
  tipMode: "porcentaje" | "monto";
  setTipMode: (m: "porcentaje" | "monto") => void;
  tipValue: number;
  setTipValue: (n: number) => void;
  discountMode: "monto" | "porcentaje";
  setDiscountMode: (m: "monto" | "porcentaje") => void;
  discountValue: number;
  setDiscountValue: (n: number) => void;
  charges: Charge[];
  setCharges: React.Dispatch<React.SetStateAction<Charge[]>>;
  received: number;
  setReceived: (n: number) => void;
  note: string;
  setNote: (s: string) => void;
  /** Código del regalo de la carta escrito en caja. */
  couponInput: string;
  setCouponInput: (s: string) => void;
  /** Cupón validado que se aplica a esta cuenta. */
  coupon: Cupon | null;
  couponBusy: boolean;
  /** Valida el código contra la base y aplica el descuento del premio. */
  validarCupon: () => Promise<void>;
  quitarCupon: () => void;

  /* ------------------------------------------- tarjeta de fidelización */
  /** Configuración del programa (meta de sellos y premio). */
  fidelidad: FidelidadConfig | null;
  /** Teléfono escrito en caja para buscar o crear al cliente. */
  clienteTel: string;
  setClienteTel: (s: string) => void;
  clienteNombre: string;
  setClienteNombre: (s: string) => void;
  clienteEmail: string;
  setClienteEmail: (s: string) => void;
  consentimientoFidelidad: boolean;
  setConsentimientoFidelidad: (v: boolean) => void;
  consentimientoConcurso: boolean;
  setConsentimientoConcurso: (v: boolean) => void;
  /** Cliente enganchado a esta cuenta (suma sello al cobrar). */
  cliente: Cliente | null;
  clienteBusy: boolean;
  /** Busca por teléfono; si no existe, deja listo el registro. */
  buscarCliente: () => Promise<void>;
  /** Crea o actualiza al cliente con los datos escritos. */
  registrarCliente: () => Promise<void>;
  quitarCliente: () => void;

  split: SplitState;
  setSplit: React.Dispatch<React.SetStateAction<SplitState>>;
  splitLines: SplitDisplayLine[];
  /** Tramos cobrados en sub-cuentas (vacío si el segmentado está apagado). */
  splitCharges: Charge[];
  /** Consumo aún sin repartir entre comensales. */
  splitSinAsignar: number;
  /** Todas las sub-cuentas cobradas y nada sin asignar: se puede cerrar. */
  splitListo: boolean;
  lastPayment: Payment | null;
  setLastPayment: (p: Payment | null) => void;
  /** Precuenta / detalle de la mesa en curso. */
  baseReceipt: (kind: "precuenta" | "detalle") => ReceiptData;
  /** Precuenta de una sub-cuenta del pago segmentado. */
  printGroup: (groupName: string, amount: number, groupLines: SplitDisplayLine[]) => void;

  /* ------------------------------------------- terminales de pago (POS) */
  /** Máquinas activas configuradas en Admin → Terminales de pago. */
  terminals: PaymentTerminal[];
  /** Máquina elegida para cobrar la parte electrónica de esta cuenta. */
  terminalId: string;
  setTerminalId: (id: string) => void;
  /** Monto que va con tarjeta/transferencia (lo que se pasa por la máquina). */
  montoElectronico: number;
  /** ¿La máquina elegida exige que el cajero confirme el resultado? */
  terminalManual: boolean;
  terminalBusy: boolean;
  /** Último intento de cobro de esta cuenta (estado, voucher, mensaje). */
  terminalIntent: TerminalIntentState | null;
  /** Envía el monto electrónico a la máquina elegida. */
  cobrarEnTerminal: () => Promise<void>;
  /** Confirma a mano el resultado que muestra la máquina. */
  confirmarTerminal: (status: IntentStatus, authCode?: string) => Promise<void>;
  /** Descarta el intento (se cobrará de otra forma). */
  olvidarTerminal: () => void;

  cobrar: () => Promise<void>;
}

/** Intento de cobro en curso, tal como lo pinta el panel de caja. */
export interface TerminalIntentState {
  id: string | null;
  terminalName: string;
  amount: number;
  status: IntentStatus;
  message: string | null;
  authCode: string | null;
  /** true = falta que alguien (webhook o cajero) cierre el resultado. */
  awaitsConfirmation: boolean;
}

/**
 * Toda la mecánica del cobro: totales, propina, descuento, pago mixto,
 * sub-cuentas y registro del pago. La vista sólo pinta lo que devuelve.
 */
export function useCheckout(selectedId: string, cashSession: CashSessionState): CheckoutState {
  const { tables, orders, pay, staff } = usePos();
  const { session } = useAuth();
  const { online } = useOfflineQueue();
  const { openSession } = cashSession;

  const [splits, setSplitsState] = useState(1);
  const [tipMode, setTipMode] = useState<"porcentaje" | "monto">("porcentaje");
  const [tipValue, setTipValue] = useState(10);
  const [discountMode, setDiscountMode] = useState<"monto" | "porcentaje">("monto");
  const [discountValue, setDiscountValue] = useState(0);
  const [charges, setCharges] = useState<Charge[]>([newCharge("tarjeta", 0)]);
  const [received, setReceived] = useState(0);
  const [note, setNote] = useState("");
  const [lastPayment, setLastPayment] = useState<Payment | null>(null);
  const [tipTo, setTipTo] = useState<"garzon" | "cajero" | "mitad" | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<Cupon | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [fidelidad, setFidelidad] = useState<FidelidadConfig | null>(null);
  const [clienteTel, setClienteTel] = useState("");
  const [clienteNombre, setClienteNombre] = useState("");
  const [clienteEmail, setClienteEmail] = useState("");
  const [consentimientoFidelidad, setConsentimientoFidelidad] = useState(false);
  const [consentimientoConcurso, setConsentimientoConcurso] = useState(false);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [clienteBusy, setClienteBusy] = useState(false);

  // La configuración del programa se lee una vez por pantalla de caja.
  useEffect(() => {
    let vivo = true;
    void fidelidadConfig().then((cfg) => {
      if (vivo) setFidelidad(cfg);
    });
    return () => {
      vivo = false;
    };
  }, []);

  /** Busca al cliente por teléfono para engancharlo a la cuenta. */
  async function buscarCliente() {
    const tel = clienteTel.replace(/[^0-9]/g, "");
    if (!tel) {
      toast.error("Escribe el teléfono del cliente");
      return;
    }
    setClienteBusy(true);
    try {
      if (session?.role === "garzon") {
        const { identidad, error } = await validarIdentidadCliente(tel);
        if (error) {
          toast.error(error);
          return;
        }
        if (!identidad) {
          toast.info("Cliente no encontrado en esta sucursal");
          return;
        }
        if (identidad.descuentoId && identidad.descuentoTipo) {
          setDiscountMode(identidad.descuentoTipo);
          setDiscountValue(identidad.descuentoValor);
          toast.success(`Identidad validada: ${identidad.nombreMascarado} · descuento autorizado`);
        } else {
          toast.success(`Identidad validada: ${identidad.nombreMascarado} · sin descuento vigente`);
        }
        return;
      }
      const { clientes, error } = await listarClientes(tel, 5);
      if (error) {
        toast.error(error);
        return;
      }
      const found = clientes.find((c) => c.telefono === tel) ?? clientes[0] ?? null;
      if (!found) {
        toast.info("Cliente nuevo: escribe su nombre y correo y toca Registrar");
        setCliente(null);
        return;
      }
      setCliente(found);
      setClienteTel(found.telefono);
      setClienteNombre(found.nombre);
      setClienteEmail(found.email);
      setConsentimientoFidelidad(found.consentimientoFidelidad);
      setConsentimientoConcurso(found.consentimientoConcurso);
      toast.success(
        `${found.nombre || "Cliente"} · ${found.sellos} de ${fidelidad?.meta ?? 10} sellos`,
      );
    } finally {
      setClienteBusy(false);
    }
  }

  /** Crea o actualiza al cliente con los datos escritos en caja. */
  async function registrarCliente() {
    if (!consentimientoFidelidad && !consentimientoConcurso) {
      toast.error(
        "Selecciona al menos una finalidad aceptada por el cliente o no guardes sus datos.",
      );
      return;
    }
    setClienteBusy(true);
    try {
      const { cliente: guardado, error } = await guardarCliente({
        telefono: clienteTel,
        nombre: clienteNombre,
        email: clienteEmail,
        consentimientoFidelidad,
        consentimientoConcurso,
      });
      if (error || !guardado) {
        toast.error(error ?? "No se pudo guardar el cliente");
        return;
      }
      setCliente(guardado);
      setClienteTel(guardado.telefono);
      toast.success("Cliente guardado 🧡");
    } finally {
      setClienteBusy(false);
    }
  }

  function quitarCliente() {
    setCliente(null);
    setClienteTel("");
    setClienteNombre("");
    setClienteEmail("");
    setConsentimientoFidelidad(false);
    setConsentimientoConcurso(false);
  }

  /* ------------------------------------------- terminales de pago (POS) */
  const {
    terminals: allTerminals,
    loaded: terminalsLoaded,
    load: loadTerminals,
    charge: chargeTerminal,
    confirm: confirmIntent,
  } = useTerminals();
  const [terminalId, setTerminalId] = useState("");
  const [terminalBusy, setTerminalBusy] = useState(false);
  const [terminalIntent, setTerminalIntent] = useState<TerminalIntentState | null>(null);

  // Las máquinas se leen una vez por sesión de caja (config del admin).
  useEffect(() => {
    if (!terminalsLoaded) void loadTerminals();
  }, [terminalsLoaded, loadTerminals]);

  const terminals = useMemo(() => allTerminals.filter((t) => t.active), [allTerminals]);

  /** Valida el regalo de la carta y, si trae descuento, lo aplica al total. */
  async function validarCupon() {
    setCouponBusy(true);
    try {
      const { cupon, error } = await buscarCupon(couponInput);
      if (error || !cupon) {
        setCoupon(null);
        toast.error(error ?? "Ese código no existe");
        return;
      }
      setCoupon(cupon);
      setCouponInput(cupon.codigo);
      if (!cupon.aprobadoEn) {
        // Sin aprobación no se aplica el descuento: se revisa en «Premios».
        toast.warning(
          cupon.rechazadoEn
            ? "Este premio fue rechazado"
            : "Premio pendiente de aprobación · apruébalo en la pestaña Premios",
        );
        return;
      }
      if (cupon.descuento > 0) {
        setDiscountMode("monto");
        setDiscountValue(cupon.descuento);
        toast.success(`Regalo aplicado · ${formatCLP(cupon.descuento)} de descuento`);
      } else {
        toast.success(cupon.premio ? `Regalo válido · ${cupon.premio}` : "Regalo válido");
      }
    } finally {
      setCouponBusy(false);
    }
  }

  function quitarCupon() {
    if (coupon && coupon.descuento > 0 && discountValue === coupon.descuento) setDiscountValue(0);
    setCoupon(null);
    setCouponInput("");
  }

  const table = tables.find((t) => t.id === selectedId);
  const order = orders.find((o) => o.tableId === selectedId);
  const subtotal = orderTotal(order);
  const totals = computeTotals(subtotal, {
    discountMode,
    discountValue,
    tipMode,
    tipValue,
    splits,
  });

  // El primer medio de pago sigue al total mientras no se toque el pago mixto.
  useEffect(() => {
    setCharges((prev) => (prev.length === 1 ? [{ ...prev[0]!, amount: totals.total }] : prev));
  }, [totals.total]);

  const items: ReceiptItem[] = (order?.lines ?? []).map((l) => ({
    qty: l.qty,
    name: l.name,
    note: l.modifiers.map((m) => m.name).join(", ") || null,
    seat: l.seat ?? null,
    unitPrice: l.unitPrice,
    total: lineTotal(l),
    at: clockLabel(l.createdAt),
  }));

  /* ------------------------------- pago segmentado por comensales */
  const [split, setSplit] = useState<SplitState>(() => emptySplit());
  // Cada mesa guarda su propio reparto: cambiar de mesa no mezcla sub-cuentas.
  // `loadedFor` evita que el reparto de la mesa anterior se guarde bajo la
  // mesa nueva durante el render intermedio del cambio.
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    setSplit(selectedId ? (loadSplit(selectedId) ?? emptySplit()) : emptySplit());
    loadedFor.current = selectedId || null;
    setTipTo(null);
  }, [selectedId]);
  useEffect(() => {
    if (selectedId && loadedFor.current === selectedId) saveSplit(selectedId, split);
  }, [selectedId, split]);

  const splitLines: SplitDisplayLine[] = (order?.lines ?? []).map((l) => ({
    id: l.id,
    qty: l.qty,
    total: lineTotal(l),
    name: l.name,
    seat: l.seat ?? null,
    note:
      [l.modifiers.map((m) => m.name).join(", "), l.seat ? `comensal ${l.seat}` : ""]
        .filter(Boolean)
        .join(" · ") || null,
  }));
  const splitAssignments = normalizeAssignments(
    splitLines,
    split.assignments,
    split.groups.map((g) => g.id),
  );
  const splitTotals = groupTotals(
    splitLines,
    splitAssignments,
    split.groups,
    totals.subtotal,
    totals.total,
  );
  // Los montos cobrados siguen al total vigente de cada comensal: sumar o
  // restar unidades, propina o descuento se refleja al instante.
  const splitGroups = syncPaidAmounts(split.groups, splitTotals);
  useEffect(() => {
    if (splitGroups !== split.groups) setSplit((s) => ({ ...s, groups: splitGroups }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitGroups]);
  const splitSinAsignar = unassignedSubtotal(splitLines, splitAssignments);
  const splitCharges: Charge[] = useMemo(
    () =>
      split.enabled
        ? splitGroups
            .filter((g) => g.paid && g.paid.amount > 0)
            .map((g) => newCharge(g.paid!.method, g.paid!.amount))
        : [],
    [split.enabled, splitGroups],
  );
  const splitListo =
    split.enabled && allGroupsPaid(splitGroups, splitTotals) && splitSinAsignar === 0;
  // Tramos vigentes del cobro: las sub-cuentas si el segmentado está activo,
  // si no, el pago mixto manual. Todo lo demás (pendiente, efectivo, vuelto,
  // máquina) se calcula sobre este único origen.
  const activeCharges = split.enabled ? splitCharges : charges;
  const pendiente = pendingAmount(totals.total, activeCharges);
  const efectivo = cashPortion(activeCharges);
  // Único cálculo de vuelto de la app (mismo criterio que `pos_checkout`).
  const vuelto = changeDue(received, activeCharges);
  const electronico = activeCharges.some((c) => c.method !== "efectivo");
  // Lo que se pasa por la máquina: todo lo que no es efectivo.
  const montoElectronico = activeCharges
    .filter((c) => c.method !== "efectivo")
    .reduce((a, c) => a + Math.max(0, c.amount), 0);

  const terminal = terminals.find((t) => t.id === terminalId) ?? null;
  const terminalManual = terminal ? isManualConfirm(terminal) : false;

  // Al cambiar de mesa se olvida el intento anterior y se preselecciona la
  // primera máquina activa (la caja no tiene que elegir cada vez).
  useEffect(() => {
    setTerminalIntent(null);
  }, [selectedId]);
  useEffect(() => {
    if (!terminalId && terminals.length > 0) setTerminalId(terminals[0]!.id);
  }, [terminalId, terminals]);

  /** Envía el monto electrónico a la máquina elegida. */
  async function cobrarEnTerminal() {
    if (!terminal) {
      toast.error("Elige la máquina con la que vas a cobrar");
      return;
    }
    if (montoElectronico <= 0) {
      toast.error("Asigna primero el monto a tarjeta o transferencia");
      return;
    }
    setTerminalBusy(true);
    try {
      const { intentId, result } = await chargeTerminal(terminal, {
        amount: montoElectronico,
        tip: terminal.supportsTip ? totals.propina : 0,
        reference: table?.code ?? "Mesa",
        ...(session?.name ? { actorName: session.name } : {}),
      });
      setTerminalIntent({
        id: intentId,
        terminalName: terminal.name,
        amount: montoElectronico,
        status: result.status,
        message: result.message ?? null,
        authCode: result.authCode ?? null,
        awaitsConfirmation: Boolean(result.awaitsConfirmation) && result.status !== "aprobado",
      });
      if (result.status === "aprobado") toast.success("Cobro aprobado en la máquina 🧡");
      else if (result.status === "rechazado")
        toast.error(result.message ?? "La máquina rechazó el cobro");
      else toast.info(result.message ?? STATUS_LABEL[result.status]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo iniciar el cobro");
    } finally {
      setTerminalBusy(false);
    }
  }

  /** Confirmación manual: la máquina cobró y el cajero cierra el resultado. */
  async function confirmarTerminal(status: IntentStatus, authCode?: string) {
    if (!terminalIntent) return;
    setTerminalBusy(true);
    try {
      if (terminalIntent.id)
        await confirmIntent(terminalIntent.id, {
          status,
          ...(authCode?.trim() ? { authCode: authCode.trim() } : {}),
        });
      setTerminalIntent({
        ...terminalIntent,
        status,
        authCode: authCode?.trim() || terminalIntent.authCode,
        awaitsConfirmation: false,
        message: STATUS_LABEL[status],
      });
      if (status === "aprobado") toast.success("Cobro confirmado 🧡");
      else toast.warning(`Cobro marcado como ${STATUS_LABEL[status].toLowerCase()}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo confirmar el cobro");
    } finally {
      setTerminalBusy(false);
    }
  }

  function olvidarTerminal() {
    setTerminalIntent(null);
  }

  const waiterName = useMemo(
    () =>
      staff.find((s) => s.id === (order?.waiterId ?? table?.waiterId))?.name ??
      order?.waiterName ??
      null,
    [staff, order?.waiterId, order?.waiterName, table?.waiterId],
  );

  const tableOwnerId = order?.waiterId ?? table?.waiterId ?? null;
  const crossCharge = Boolean(tableOwnerId) && tableOwnerId !== (session?.id ?? null);
  const hasTableAndOrder = Boolean(table && order);

  // Una propina sólo puede acreditarse a un garzón responsable. Si la mesa
  // todavía no tiene uno, evitar que el valor predeterminado del 10% bloquee
  // el cobro al final del flujo: se ajusta a 0% y se informa en pantalla.
  useEffect(() => {
    if (hasTableAndOrder && !tableOwnerId && totals.propina > 0) {
      setTipMode("porcentaje");
      setTipValue(0);
      toast.warning("No hay garzón asignado; la propina se ajustó automáticamente a 0%.");
    }
  }, [hasTableAndOrder, tableOwnerId, totals.propina]);

  function baseReceipt(kind: "precuenta" | "detalle"): ReceiptData {
    return {
      kind,
      ticket: order?.ticket ?? "#—",
      tableCode: table?.code ?? "—",
      guests: table?.guests ?? null,
      waiterName,
      cashierName: session?.name ?? null,
      dateLabel: receiptDateLabel(),
      items,
      totals: {
        subtotal: totals.subtotal,
        descuento: totals.descuento,
        propina: totals.propina,
        total: totals.total,
        porPersona: totals.porPersona,
        splits,
      },
      note: note || null,
    };
  }

  function printGroup(groupName: string, amount: number, groupLines: SplitDisplayLine[]) {
    printReceipt({
      kind: "precuenta",
      ticket: order?.ticket ?? "#—",
      tableCode: table?.code ?? "—",
      guests: table?.guests ?? null,
      waiterName,
      cashierName: session?.name ?? null,
      dateLabel: receiptDateLabel(),
      items: groupLines.map((l) => ({
        qty: l.qty,
        name: l.name,
        note: l.note ?? null,
        seat: l.seat ?? null,
        total: l.total,
      })),
      totals: {
        subtotal: groupLines.reduce((a, l) => a + l.total, 0),
        descuento: 0,
        propina: 0,
        total: amount,
        porPersona: null,
        splits: 1,
      },
      note: `Sub-cuenta · ${groupName}`,
    });
  }

  async function cobrar() {
    if (!table) return;
    if (!openSession) {
      toast.error("La caja está cerrada: ábrela antes de cobrar.");
      return;
    }
    // Con la conexión de vuelta, primero se reconcilian los ingresos de
    // emergencia: si no, la venta queda a nombre de un turno sin firmar.
    if (online && emergencyNeedsReconcile()) {
      toast.error(EMERGENCY_RECONCILE_MSG);
      return;
    }
    if (split.enabled && !splitListo) {
      toast.error(
        splitSinAsignar > 0
          ? `Falta repartir ${formatCLP(splitSinAsignar)} de consumo entre los comensales`
          : "Todavía hay sub-cuentas sin cobrar",
      );
      return;
    }
    const clean = activeCharges.filter((c) => c.amount > 0);
    if (clean.length === 0) {
      toast.error("Asigna el monto a un medio de pago");
      return;
    }
    // Si se pasó el cobro por una máquina, no se cierra la mesa hasta que el
    // resultado esté cerrado (webhook o confirmación del cajero).
    if (terminalIntent && terminalIntent.awaitsConfirmation) {
      toast.error("Confirma en la máquina si el cobro quedó aprobado o rechazado");
      return;
    }
    if (terminalIntent && terminalIntent.status !== "aprobado") {
      toast.error(
        `El cobro de la máquina quedó como ${STATUS_LABEL[terminalIntent.status].toLowerCase()}: cóbralo de nuevo o descarta el intento`,
      );
      return;
    }

    if (Math.abs(pendingAmount(totals.total, clean)) > 1) {
      toast.error(
        split.enabled
          ? "Las sub-cuentas no suman el total de la mesa"
          : pendiente > 0
            ? `Faltan ${formatCLP(pendiente)} por asignar`
            : `Sobran ${formatCLP(-pendiente)} en los medios de pago`,
      );
      return;
    }
    if (totals.propina > 0 && !tableOwnerId) {
      toast.error(
        "Esta mesa no tiene garzón asignado. Pídele al administrador que asigne uno antes de cobrar la propina.",
      );
      return;
    }
    if (crossCharge && totals.propina > 0 && !tipTo) {
      toast.error(`Confirma que la propina corresponde a ${waiterName ?? "el garzón de la mesa"}`);
      return;
    }
    const tipOwnerName =
      tipTo === "cajero"
        ? (session?.name ?? "quien cobra")
        : tipTo === "mitad"
          ? `mitad ${waiterName ?? "garzón"} / mitad ${session?.name ?? "cajero"}`
          : (waiterName ?? "garzón de la mesa");
    // Cobro cruzado: queda escrito en la boleta y en el registro de dinero
    // quién atendió, quién cobró y a quién va la propina.
    const crossNote = crossCharge
      ? `Cobro cruzado · atendió ${waiterName ?? "—"} · cobró ${session?.name ?? "—"}` +
        (totals.propina > 0 ? ` · propina para ${tipOwnerName}` : "")
      : "";
    const couponNote = coupon
      ? `Regalo ${coupon.codigo}${coupon.premio ? ` · ${coupon.premio}` : ""}` +
        (coupon.descuento > 0 ? ` · −${formatCLP(coupon.descuento)}` : "")
      : "";
    const splitNote = split.enabled
      ? splitGroups
          .filter((g) => g.paid)
          .map((g) => `${g.name}: ${formatCLP(g.paid!.amount)} ${METHOD_LABEL[g.paid!.method]}`)
          .join(" · ")
      : "";
    // El voucher de la máquina queda escrito en el pago para conciliar el corte.
    const terminalNote = terminalIntent
      ? `Terminal ${terminalIntent.terminalName} · ${formatCLP(terminalIntent.amount)} aprobado` +
        (terminalIntent.authCode ? ` · voucher ${terminalIntent.authCode}` : "")
      : "";
    try {
      const saved = await pay(table.id, dominantMethod(clean), totals.total, {
        tip: totals.propina,
        tipPercent: tipMode === "porcentaje" ? tipValue : null,
        splits: split.enabled ? splitGroups.filter((g) => g.paid).length : splits,
        discount: totals.descuento,
        received: efectivo > 0 ? received || efectivo : null,
        change: efectivo > 0 ? vuelto : null,
        note:
          [note, crossNote, couponNote, splitNote, terminalNote].filter(Boolean).join(" | ") ||
          null,

        breakdown: clean.map((c) => ({ method: c.method, amount: c.amount })),
        items: items.map((i) => ({
          qty: i.qty,
          name: i.name,
          note: i.note ?? null,
          seat: i.seat ?? null,
          total: i.total,
        })),
      });
      toast.success(
        `Mesa ${table.code} cobrada · ${formatCLP(totals.total)} · ${chargesLabel(clean, formatCLP)}`,
      );
      // Autoservicio: el pedido del comensal entra a preparación recién ahora.
      const enPreparacion = await marcarCobrado(table.code);
      if (enPreparacion > 0) {
        toast.success(`Mesa ${table.code}: ${enPreparacion} plato(s) pasaron a cocina 👨‍🍳`);
      }
      if (crossCharge) {
        logMoney("cobro_cruzado", {
          mesa: table.code,
          atendio: waiterName,
          atendio_id: tableOwnerId,
          cobro: session?.name ?? null,
          cobro_id: session?.id ?? null,
          propina: totals.propina,
          propina_para: totals.propina > 0 ? tipOwnerName : null,
        });
      }
      if (coupon && coupon.aprobadoEn) {
        const { ok, error } = await canjearCupon(coupon.codigo, session?.name ?? "");
        if (!ok) toast.error(error ?? "No se pudo marcar el regalo como usado");
        setCoupon(null);
        setCouponInput("");
      }
      // Tarjeta de fidelización: la visita queda ligada al cliente con el
      // detalle de lo consumido (así se ve qué pide cada quien).
      if (cliente) {
        const { resultado, error } = await registrarVisita({
          clienteId: cliente.id,
          mesa: table.code,
          total: totals.total,
          items: items.map((i) => ({ name: i.name, qty: i.qty, total: i.total })),
          por: session?.name ?? "",
        });
        if (error) toast.error(error);
        else if (resultado) {
          toast.success(
            resultado.premioListo
              ? `¡Tarjeta completa! ${resultado.premio || "Premio disponible"} para ${cliente.nombre || "el cliente"}`
              : `Sello ${resultado.sellos} de ${resultado.meta} para ${cliente.nombre || "el cliente"}`,
          );
        }
        quitarCliente();
      }
      if (saved) setLastPayment(saved);
      setSplitsState(1);
      setDiscountValue(0);
      setNote("");
      setReceived(0);
      setCharges([newCharge("tarjeta", 0)]);
      setTipTo(null);
      clearSplit(table.id);
      setSplit(emptySplit());
      setTerminalIntent(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo registrar el pago");
    }
  }

  return {
    table,
    order,
    waiterName,
    crossCharge,
    cashierName: session?.name ?? null,
    tipTo,
    setTipTo,
    subtotal,
    totals,
    pendiente,
    efectivo,
    vuelto,
    online,
    electronico,
    splits,
    setSplits: (fn) => setSplitsState((s) => fn(s)),
    tipMode,
    setTipMode,
    tipValue,
    setTipValue,
    discountMode,
    setDiscountMode,
    discountValue,
    setDiscountValue,
    charges,
    setCharges,
    received,
    setReceived,
    note,
    setNote,
    couponInput,
    setCouponInput,
    coupon,
    couponBusy,
    validarCupon,
    quitarCupon,
    fidelidad,
    clienteTel,
    setClienteTel,
    clienteNombre,
    setClienteNombre,
    clienteEmail,
    setClienteEmail,
    consentimientoFidelidad,
    setConsentimientoFidelidad,
    consentimientoConcurso,
    setConsentimientoConcurso,
    cliente,
    clienteBusy,
    buscarCliente,
    registrarCliente,
    quitarCliente,
    split,
    setSplit,
    splitLines,
    splitCharges,
    splitSinAsignar,
    splitListo,
    lastPayment,
    setLastPayment,
    baseReceipt,
    printGroup,
    terminals,
    terminalId,
    setTerminalId,
    montoElectronico,
    terminalManual,
    terminalBusy,
    terminalIntent,
    cobrarEnTerminal,
    confirmarTerminal,
    olvidarTerminal,
    cobrar,
  };
}
