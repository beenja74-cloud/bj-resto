/* ============================================================
 * Autoservicio: el comensal pide desde la carta pública.
 *
 * El garzón pasa a ser opcional: si el admin lo activa, quien escanea el
 * QR elige su mesa, arma el pedido y este se manda solo a cocina cuando
 * pasan los minutos configurados (o antes, si toca «mandar ya»).
 *
 * Todo pasa por funciones de la base pensadas para visitantes anónimos
 * (la migración canónica de autoservicio): la carta nunca
 * escribe directo en las tablas del POS.
 * ========================================================== */

import { supabase } from "@/integrations/supabase/client";
import { tenantKey } from "@/lib/tenant-storage";

export interface AutoservicioMesa {
  id: string;
  code: string;
  sectionName: string;
  status: string;
  /** Identificador visible del cartel de la mesa (ej: «AUTO 12»). */
  tag: string;
  /** La mesa está libre ahora mismo. */
  libre: boolean;
}

/** Estado de aceptación del pedido del comensal. */
export type AprobacionEstado = "auto" | "pendiente" | "aceptado" | "rechazado";

export interface AutoservicioLinea {
  id: string;
  name: string;
  qty: number;
  unitPrice: number;
  sent: boolean;
  holdUntil: string | null;
  createdAt: string | null;
  approval: AprobacionEstado;
  /** Quién resolvió: «admin» o «cocina». */
  decidedRole: string;
  rejectReason: string;
}

/** Una línea pedida por un comensal esperando el visto bueno. */
export interface AutoservicioSolicitud {
  lineId: string;
  orderId: string;
  tableCode: string;
  tableTag: string;
  customerKey: string;
  name: string;
  qty: number;
  unitPrice: number;
  createdAt: string | null;
}

const KEY = () => tenantKey("carta-autoservicio-cliente");

/** Identifica al teléfono del comensal para que sólo vea y edite lo suyo. */
export function customerKey(): string {
  if (typeof window === "undefined") return "";
  try {
    const saved = window.localStorage.getItem(KEY());
    if (saved) return saved;
    const nuevo = crypto.randomUUID();
    window.localStorage.setItem(KEY(), nuevo);
    return nuevo;
  } catch {
    return "sin-almacenamiento";
  }
}

/** Mesa recordada en este teléfono (para no volver a elegirla). */
export function savedTable(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(`${KEY()}:mesa`) ?? "";
  } catch {
    return "";
  }
}

export function rememberTable(code: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${KEY()}:mesa`, code);
  } catch {
    /* sin almacenamiento: la mesa vale sólo para esta visita */
  }
}

/** Datos que el comensal registra antes de pedir. */
export interface RegistroComensal {
  nombre: string;
  telefono: string;
}

/** Registro guardado en este teléfono (nombre y contacto del comensal). */
export function savedRegistro(): RegistroComensal {
  if (typeof window === "undefined") return { nombre: "", telefono: "" };
  try {
    const raw = window.localStorage.getItem(`${KEY()}:registro`);
    if (!raw) return { nombre: "", telefono: "" };
    const p = JSON.parse(raw) as Partial<RegistroComensal>;
    return { nombre: String(p.nombre ?? ""), telefono: String(p.telefono ?? "") };
  } catch {
    return { nombre: "", telefono: "" };
  }
}

export function rememberRegistro(r: RegistroComensal) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${KEY()}:registro`, JSON.stringify(r));
  } catch {
    /* sin almacenamiento: los datos valen sólo para esta visita */
  }
}

/** Mesas que aceptan pedidos del comensal. Lista vacía si está apagado. */
export async function fetchMesas(): Promise<AutoservicioMesa[]> {
  const { data, error } = await supabase.rpc("pos_autoservicio_mesas");
  if (error || !Array.isArray(data)) return [];
  return (data as Record<string, unknown>[]).map((r) => ({
    id: String(r["id"] ?? ""),
    code: String(r["code"] ?? ""),
    sectionName: String(r["section_name"] ?? ""),
    status: String(r["status"] ?? "libre"),
    tag: String(r["tag"] ?? "") || `Mesa ${String(r["code"] ?? "")}`,
    libre: r["libre"] === undefined ? true : Boolean(r["libre"]),
  }));
}

/** Manda el pedido del comensal: queda en espera los minutos configurados. */
export async function enviarPedido(
  mesa: string,
  items: { itemId: string; qty: number; note?: string }[],
  registro?: RegistroComensal,
): Promise<{ holdUntil: string | null; error: string | null }> {
  const base = {
    p_table_code: mesa,
    p_customer_key: customerKey(),
    p_items: items.map((i) => ({ item_id: i.itemId, qty: i.qty, note: i.note ?? "" })),
  };
  const conRegistro = registro
    ? { ...base, p_customer_name: registro.nombre, p_customer_phone: registro.telefono ?? "" }
    : base;
  let { data, error } = await supabase.rpc(
    "pos_autoservicio_pedir",
    conRegistro as unknown as Record<string, unknown>,
  );
  // Si la base todavía no tiene la versión con datos del comensal, se manda
  // el pedido igual (el nombre queda sólo en este teléfono).
  if (error && registro && /pos_autoservicio_pedir|function|schema cache/i.test(error.message)) {
    ({ data, error } = await supabase.rpc(
      "pos_autoservicio_pedir",
      base as unknown as Record<string, unknown>,
    ));
  }
  if (error) return { holdUntil: null, error: error.message };
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  return { holdUntil: (row?.["hold_until"] as string) ?? null, error: null };
}

/** Lo que este teléfono lleva pedido en su mesa. */
export async function fetchLineas(mesa: string): Promise<AutoservicioLinea[]> {
  const { data, error } = await supabase.rpc("pos_autoservicio_lineas", {
    p_table_code: mesa,
    p_customer_key: customerKey(),
  });
  if (error || !Array.isArray(data)) return [];
  return (data as Record<string, unknown>[]).map((r) => ({
    id: String(r["id"] ?? ""),
    name: String(r["name"] ?? ""),
    qty: Number(r["qty"] ?? 0),
    unitPrice: Number(r["unit_price"] ?? 0),
    sent: Boolean(r["sent"]),
    holdUntil: (r["hold_until"] as string) ?? null,
    createdAt: (r["created_at"] as string) ?? null,
    approval: (String(r["approval_status"] ?? "auto") || "auto") as AprobacionEstado,
    decidedRole: String(r["decided_role"] ?? ""),
    rejectReason: String(r["reject_reason"] ?? ""),
  }));
}

/* ---------- Aceptación del pedido (admin manda, cocina apoya) ---------- */

/** Pedidos de comensales esperando el visto bueno (admin y cocina). */
export async function fetchSolicitudes(): Promise<AutoservicioSolicitud[]> {
  const { data, error } = await supabase.rpc("pos_autoservicio_solicitudes");
  if (error || !Array.isArray(data)) return [];
  return (data as Record<string, unknown>[]).map((r) => ({
    lineId: String(r["line_id"] ?? ""),
    orderId: String(r["order_id"] ?? ""),
    tableCode: String(r["table_code"] ?? ""),
    tableTag: String(r["table_tag"] ?? ""),
    customerKey: String(r["customer_key"] ?? ""),
    name: String(r["name"] ?? ""),
    qty: Number(r["qty"] ?? 0),
    unitPrice: Number(r["unit_price"] ?? 0),
    createdAt: (r["created_at"] as string) ?? null,
  }));
}

/**
 * Acepta o rechaza líneas pedidas por el comensal. Queda registrado quién
 * respondió; lo que resolvió el admin no lo puede cambiar la cocina.
 */
export async function responderSolicitud(opts: {
  lineIds: string[];
  aceptar: boolean;
  quien: string;
  rol: string;
  motivo?: string;
}): Promise<{ count: number; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_autoservicio_responder", {
    p_line_ids: opts.lineIds,
    p_accept: opts.aceptar,
    p_by: opts.quien,
    p_role: opts.rol,
    p_reason: opts.motivo ?? "",
  });
  if (error) return { count: 0, error: error.message };
  return { count: Number(data ?? 0), error: null };
}

/** Se arrepintió: quita una línea que todavía no sale a cocina. */
export async function cancelarLinea(lineId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("pos_autoservicio_cancelar", {
    p_line_id: lineId,
    p_customer_key: customerKey(),
  });
  return !error && Boolean(data);
}

/** Adelanta el envío: lo pendiente sale a cocina ahora. */
export async function enviarYa(mesa: string): Promise<string | null> {
  const { error } = await supabase.rpc("pos_autoservicio_enviar_ya", {
    p_table_code: mesa,
    p_customer_key: customerKey(),
  });
  return error?.message ?? null;
}

/**
 * Manda a cocina todo lo que cumplió su plazo. La llama la carta del
 * comensal y también la pantalla de cocina, así el pedido sale aunque el
 * cliente haya cerrado el teléfono.
 */
export async function liberarPendientes(): Promise<number> {
  const { data, error } = await supabase.rpc("pos_autoservicio_liberar");
  if (error) return 0;
  return Number(data ?? 0);
}

/** Segundos que faltan para que el pedido se vaya a cocina. */
export function secondsLeft(holdUntil: string | null): number {
  if (!holdUntil) return 0;
  return Math.max(0, Math.round((new Date(holdUntil).getTime() - Date.now()) / 1000));
}

export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/* ---------- Cobrar primero, preparar después (64_pos-autoservicio-cobro) ---------- */

/** Estado general del pedido del comensal, para el panel flotante. */
export interface AutoservicioEstado {
  estado: "sin_pedido" | "esperando" | "por_cobrar" | "preparando" | "rechazado" | "aceptado";
  mensaje: string;
  total: number;
  pendientes: number;
  porCobrar: number;
  enCocina: number;
  rechazados: number;
}

/** Mesa aceptada esperando que el garzón vaya a cobrar. */
export interface AutoservicioPorCobrar {
  tableCode: string;
  tableTag: string;
  orderId: string;
  lineas: number;
  total: number;
  desde: string | null;
}

/** Un solo estado para el panel flotante del comensal. */
export async function fetchEstado(mesa: string): Promise<AutoservicioEstado | null> {
  if (!mesa) return null;
  const { data, error } = await supabase.rpc("pos_autoservicio_estado", {
    p_table_code: mesa,
    p_customer_key: customerKey(),
  });
  if (error) return null;
  const r = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  if (!r) return null;
  return {
    estado: (String(r["estado"] ?? "sin_pedido") || "sin_pedido") as AutoservicioEstado["estado"],
    mensaje: String(r["mensaje"] ?? ""),
    total: Number(r["total"] ?? 0),
    pendientes: Number(r["pendientes"] ?? 0),
    porCobrar: Number(r["por_cobrar"] ?? 0),
    enCocina: Number(r["en_cocina"] ?? 0),
    rechazados: Number(r["rechazados"] ?? 0),
  };
}

/** Mesas de autoservicio aceptadas que hay que ir a cobrar (garzón/caja). */
export async function fetchPorCobrar(): Promise<AutoservicioPorCobrar[]> {
  const { data, error } = await supabase.rpc("pos_autoservicio_por_cobrar");
  if (error || !Array.isArray(data)) return [];
  return (data as Record<string, unknown>[]).map((r) => ({
    tableCode: String(r["table_code"] ?? ""),
    tableTag: String(r["table_tag"] ?? ""),
    orderId: String(r["order_id"] ?? ""),
    lineas: Number(r["lineas"] ?? 0),
    total: Number(r["total"] ?? 0),
    desde: (r["desde"] as string) ?? null,
  }));
}

/**
 * Caja cobró la mesa: recién ahí el pedido del comensal entra a cocina.
 * Devuelve cuántas líneas pasaron a preparación.
 */
export async function marcarCobrado(mesa: string): Promise<number> {
  if (!mesa) return 0;
  const { data, error } = await supabase.rpc("pos_autoservicio_cobrado", {
    p_table_code: mesa,
  });
  if (error) return 0;
  return Number(data ?? 0);
}

/**
 * El garzón confirma en la mesa que ya cobró (autoservicio). Recién con esa
 * confirmación el pedido entra a cocina. Si la base todavía no tiene la
 * versión con nombre y forma de pago, se usa la confirmación simple.
 */
export async function confirmarCobroGarzon(
  mesa: string,
  quien: string,
  metodo: "efectivo" | "tarjeta" | "transferencia" = "efectivo",
): Promise<{ lineas: number; error: string | null }> {
  if (!mesa) return { lineas: 0, error: "Mesa desconocida" };
  const { data, error } = await supabase.rpc("pos_autoservicio_cobrado_por", {
    p_table_code: mesa,
    p_by: quien,
    p_metodo: metodo,
  });
  if (!error) return { lineas: Number(data ?? 0), error: null };
  if (/function|schema cache|does not exist/i.test(error.message)) {
    const lineas = await marcarCobrado(mesa);
    return { lineas, error: lineas > 0 ? null : "No había nada por cobrar en esta mesa" };
  }
  return { lineas: 0, error: error.message };
}
