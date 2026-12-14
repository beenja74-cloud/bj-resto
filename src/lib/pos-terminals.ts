/* ============================================================
 * Terminales de pago (máquinas POS) · capa de drivers
 *
 * Idea: la caja nunca habla directo con SumUp, Redelcom, Mercado Pago o
 * BancoEstado. Habla con un `TerminalDriver`, y cada proveedor implementa
 * ese contrato. Agregar una máquina nueva = un driver más en DRIVERS y una
 * fila en `payment_terminals` (configurable desde Admin, sin tocar código).
 *
 * Transportes reales que usan estas máquinas en Chile/LatAm:
 *  · deeplink → se abre la app del proveedor en la misma tablet (SumUp,
 *               Redelcom en POS Android) y vuelve con el resultado
 *  · bridge   → un servicio HTTP en la red del local / app puente habla con
 *               el POS por su API local (Redelcom, integraciones caseras)
 *  · cloud    → API en la nube + webhook (Mercado Pago Point)
 *  · manual   → se cobra en la máquina y el cajero confirma en la app
 *               (BancoEstado/Compraquí y cualquier máquina sin API)
 * ========================================================== */

export type TerminalProvider = "manual" | "sumup" | "redelcom" | "mercadopago" | "bancoestado";

export type TerminalTransport = "deeplink" | "bridge" | "cloud" | "manual";

export type PaymentMethod = "efectivo" | "tarjeta" | "transferencia";

export type IntentStatus = "pendiente" | "aprobado" | "rechazado" | "anulado" | "expirado";

export interface PaymentTerminal {
  id: string;
  name: string;
  provider: TerminalProvider;
  mode: "test" | "live";
  method: PaymentMethod;
  /** Config libre del driver: device_id, merchant_id, affiliate_id, etc. */
  config: Record<string, string>;
  bridgeUrl: string | null;
  supportsTip: boolean;
  supportsVoid: boolean;
  active: boolean;
  sort: number;
}

export const DEFAULT_TERMINAL: PaymentTerminal = {
  id: "",
  name: "",
  provider: "manual",
  mode: "test",
  method: "tarjeta",
  config: {},
  bridgeUrl: null,
  supportsTip: true,
  supportsVoid: false,
  active: true,
  sort: 0,
};

/** Petición de cobro que la caja entrega al driver. */
export interface ChargeRequest {
  /** Monto total a cobrar (CLP, sin decimales). */
  amount: number;
  /** Propina incluida en el monto (informativa para la máquina). */
  tip?: number;
  /** Mesa o ticket, se muestra en el voucher del proveedor. */
  reference: string;
  /** Llave idempotente: reintentar no duplica el cobro. */
  clientKey: string;
  /** URL a la que el proveedor debe volver (deeplink) o notificar (cloud). */
  returnUrl?: string;
}

/** Resultado normalizado: todos los proveedores responden esto. */
export interface ChargeResult {
  status: IntentStatus;
  externalId?: string | null;
  authCode?: string | null;
  cardLast4?: string | null;
  cardBrand?: string | null;
  installments?: number | null;
  /** Mensaje para el cajero (aprobado, rechazado, sin señal, etc.). */
  message?: string;
  /** Respuesta cruda del proveedor, se guarda para conciliar. */
  raw?: unknown;
  /** true = hay que preguntar el estado después (webhook o polling). */
  awaitsConfirmation?: boolean;
}

export interface TerminalDriver {
  provider: TerminalProvider;
  label: string;
  transport: TerminalTransport;
  /** Campos que el admin debe llenar para esta máquina. */
  fields: { key: string; label: string; hint?: string; required?: boolean }[];
  /** Secretos (tokens privados) que deben existir en el proyecto. */
  secrets?: string[];
  /** ¿Está lista la configuración de esta máquina? */
  validate: (t: PaymentTerminal) => string | null;
  /** Inicia el cobro en la máquina. */
  charge: (t: PaymentTerminal, req: ChargeRequest) => Promise<ChargeResult>;
  /** Consulta el estado de un cobro iniciado (polling / reintento). */
  status?: (t: PaymentTerminal, externalId: string) => Promise<ChargeResult>;
  /** Anula o reversa un cobro aprobado (si la máquina lo soporta). */
  cancel?: (t: PaymentTerminal, externalId: string) => Promise<ChargeResult>;
}

/* ---------------------------------------------------------------- utils */

function missing(t: PaymentTerminal, keys: string[]): string | null {
  const faltan = keys.filter((k) => !(t.config[k] ?? "").trim());
  return faltan.length ? `Falta configurar: ${faltan.join(", ")}` : null;
}

/**
 * Respuesta JSON de un proveedor. No confiamos en su forma: se lee campo a
 * campo con los ayudantes de abajo, nunca se declara una forma que la máquina
 * no está obligada a cumplir.
 */
type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : {};
}

/** Primer campo con contenido, como texto limpio; `null` si ninguno trae dato. */
function pickText(source: JsonRecord, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = source[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
  }
  return null;
}

/** Primer campo numérico válido; `null` si ninguno lo es. */
function pickNumber(source: JsonRecord, ...keys: string[]): number | null {
  for (const k of keys) {
    const v = source[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return Number(v);
  }
  return null;
}

/** POST JSON contra un puente local con timeout (la red del local falla). */
async function postJson(
  url: string,
  body: unknown,
  timeoutMs = 90_000,
): Promise<{ ok: boolean; status: number; data: JsonRecord | null }> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = { "content-type": "application/json" };
    // Las rutas propias (`/api/...`) exigen el turno y el local: el servidor
    // vuelve a comprobarlos contra la base antes de mover un peso.
    if (url.startsWith("/api/")) {
      const { getTenantContext } = await import("@/lib/tenant/context");
      const ctx = getTenantContext();
      if (ctx.token) headers["x-pos-token"] = ctx.token;
      if (ctx.slug) headers["x-pos-sucursal"] = ctx.slug;
      headers["x-pos-device"] = ctx.deviceId;
    }
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: ac.signal,
    });
    const text = await res.text();
    let data: JsonRecord | null = null;
    try {
      data = text ? asRecord(JSON.parse(text)) : null;
    } catch {
      data = { raw: text };
    }

    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

/** Traduce estados de proveedores a nuestro vocabulario. */
export function normalizeStatus(value: unknown): IntentStatus {
  const s = String(value ?? "").toLowerCase();
  if (["approved", "aprobado", "success", "successful", "paid", "finished", "ok"].includes(s))
    return "aprobado";
  if (["rejected", "rechazado", "failed", "declined", "error"].includes(s)) return "rechazado";
  if (["canceled", "cancelled", "anulado", "voided", "refunded"].includes(s)) return "anulado";
  if (["expired", "expirado", "timeout"].includes(s)) return "expirado";
  return "pendiente";
}

/* ---------------------------------------------------------------- drivers */

/**
 * Manual · la máquina cobra sola y el cajero confirma en la app.
 * Es el driver que usan BancoEstado/Compraquí y cualquier POS sin API.
 */
const manualDriver: TerminalDriver = {
  provider: "manual",
  label: "Confirmación manual (cualquier máquina)",
  transport: "manual",
  fields: [],
  validate: () => null,
  charge: async () => ({
    status: "pendiente",
    awaitsConfirmation: true,
    message: "Cobra en la máquina y confirma el resultado en la caja.",
  }),
};

const bancoestadoDriver: TerminalDriver = {
  ...manualDriver,
  provider: "bancoestado",
  label: "BancoEstado / Compraquí (confirmación manual)",
  fields: [
    { key: "terminal_serial", label: "Serie del POS", hint: "Aparece detrás de la máquina" },
    { key: "comercio", label: "Código de comercio" },
  ],
};

/**
 * SumUp · el lector se maneja desde la app SumUp instalada en la tablet.
 * Se abre por deep link con el monto y vuelve al POS con el resultado.
 */
const sumupDriver: TerminalDriver = {
  provider: "sumup",
  label: "SumUp (app en la tablet · deep link)",
  transport: "deeplink",
  fields: [
    { key: "affiliate_key", label: "Affiliate key", required: true },
    { key: "merchant_code", label: "Código de comercio", required: true },
    { key: "currency", label: "Moneda", hint: "CLP, EUR, BRL…" },
  ],
  validate: (t) => missing(t, ["affiliate_key", "merchant_code"]),
  charge: async (t, req) => {
    const currency = t.config["currency"] || "CLP";
    const callback = req.returnUrl ?? `${window.location.origin}/caja`;
    const url =
      `sumupmerchant://pay/1.0?affiliate-key=${encodeURIComponent(t.config["affiliate_key"] ?? "")}` +
      `&app-id=${encodeURIComponent(window.location.host)}` +
      `&total=${req.amount}&currency=${currency}` +
      `&title=${encodeURIComponent(req.reference)}` +
      `&foreign-tx-id=${encodeURIComponent(req.clientKey)}` +
      `&callback=${encodeURIComponent(callback)}`;
    window.location.href = url;
    return {
      status: "pendiente",
      awaitsConfirmation: true,
      message: "Abriendo SumUp… al volver confirma el resultado del lector.",
      raw: { url },
    };
  },
};

/**
 * Redelcom · POS Android chileno. Se integra por su API local (puente en la
 * red del local o la propia app instalada en el POS).
 */
const redelcomDriver: TerminalDriver = {
  provider: "redelcom",
  label: "Redelcom (POS Android · API local)",
  transport: "bridge",
  fields: [
    { key: "terminal_id", label: "ID del terminal", required: true },
    { key: "comercio", label: "Código de comercio" },
  ],
  validate: (t) =>
    !t.bridgeUrl?.trim()
      ? "Falta la URL del puente (ej: http://192.168.1.50:8080)"
      : missing(t, ["terminal_id"]),
  charge: async (t, req) => {
    try {
      const res = await postJson(`${t.bridgeUrl!.replace(/\/$/, "")}/venta`, {
        terminal: t.config["terminal_id"],
        comercio: t.config["comercio"] ?? null,
        monto: req.amount,
        propina: req.tip ?? 0,
        ticket: req.reference,
        idempotencia: req.clientKey,
      });
      if (!res.ok)
        return { status: "rechazado", message: `Puente respondió ${res.status}`, raw: res.data };
      const d = asRecord(res.data);
      return {
        status: normalizeStatus(d["estado"] ?? d["status"]),
        externalId: pickText(d, "id", "operacion"),
        authCode: pickText(d, "codigo_autorizacion", "auth"),
        cardLast4: pickText(d, "ultimos4", "last4"),
        cardBrand: pickText(d, "marca", "brand"),
        installments: pickNumber(d, "cuotas"),
        message: pickText(d, "mensaje", "message") ?? "Respuesta del terminal",
        raw: d,
      };
    } catch (e) {
      return {
        status: "pendiente",
        awaitsConfirmation: true,
        message:
          e instanceof Error && e.name === "AbortError"
            ? "El terminal no respondió a tiempo: confirma el resultado a mano."
            : "Sin conexión con el terminal: confirma el resultado a mano.",
      };
    }
  },
  status: async (t, externalId) => {
    const res = await postJson(`${t.bridgeUrl!.replace(/\/$/, "")}/estado`, { id: externalId });
    const d = asRecord(res.data);
    return { status: normalizeStatus(d["estado"] ?? d["status"]), raw: res.data };
  },
};

/**
 * Mercado Pago Point · API en la nube. El POS crea una "intención" y el
 * resultado llega por webhook a /api/public/pos-terminal-webhook.
 * La llamada va por el servidor para no exponer el access token.
 */
const mercadopagoDriver: TerminalDriver = {
  provider: "mercadopago",
  label: "Mercado Pago Point (nube + webhook)",
  transport: "cloud",
  fields: [
    { key: "device_id", label: "Device ID del Point", required: true },
    { key: "store_id", label: "ID de sucursal" },
    { key: "pos_id", label: "ID de caja (POS)" },
  ],
  secrets: ["MERCADOPAGO_ACCESS_TOKEN"],
  validate: (t) => missing(t, ["device_id"]),
  charge: async (t, req) => {
    try {
      const res = await postJson("/api/public/pos-terminal-charge", {
        provider: "mercadopago",
        deviceId: t.config["device_id"],
        mode: t.mode,
        amount: req.amount,
        tip: req.tip ?? 0,
        reference: req.reference,
        clientKey: req.clientKey,
      });
      const d = asRecord(res.data);
      if (!res.ok)
        return {
          status: "rechazado",
          message: pickText(d, "error") ?? `Mercado Pago respondió ${res.status}`,
          raw: res.data,
        };
      return {
        status: normalizeStatus(d["status"]),
        externalId: pickText(d, "id"),
        awaitsConfirmation: true,
        message: "Cobro enviado al Point: sigue las instrucciones en la máquina.",
        raw: res.data,
      };
    } catch {
      return {
        status: "pendiente",
        awaitsConfirmation: true,
        message: "Sin internet: confirma el cobro a mano cuando la máquina responda.",
      };
    }
  },
};

export const DRIVERS: Record<TerminalProvider, TerminalDriver> = {
  manual: manualDriver,
  bancoestado: bancoestadoDriver,
  sumup: sumupDriver,
  redelcom: redelcomDriver,
  mercadopago: mercadopagoDriver,
};

export const PROVIDERS = Object.keys(DRIVERS) as TerminalProvider[];

export function driverFor(provider: TerminalProvider): TerminalDriver {
  return DRIVERS[provider] ?? manualDriver;
}

export const PROVIDER_LABEL: Record<TerminalProvider, string> = {
  manual: manualDriver.label,
  bancoestado: bancoestadoDriver.label,
  sumup: sumupDriver.label,
  redelcom: redelcomDriver.label,
  mercadopago: mercadopagoDriver.label,
};

export const STATUS_LABEL: Record<IntentStatus, string> = {
  pendiente: "Esperando la máquina",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
  anulado: "Anulado",
  expirado: "Expirado",
};

/** ¿Esta máquina necesita que el cajero confirme el resultado a mano? */
export function isManualConfirm(t: PaymentTerminal): boolean {
  return driverFor(t.provider).transport === "manual";
}

/** Llave idempotente estable para un cobro (mesa + monto + minuto). */
export function terminalClientKey(reference: string, amount: number): string {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  return `pos-${reference}-${Math.round(amount)}-${stamp}`;
}
