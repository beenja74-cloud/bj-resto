import { create } from "zustand";
import { supabase } from "@/integrations/supabase/client";
import { dbErrorMessage } from "@/lib/db-errors";
import { getPosToken } from "@/lib/pos-session";
import {
  DEFAULT_TERMINAL,
  driverFor,
  terminalClientKey,
  type ChargeRequest,
  type ChargeResult,
  type IntentStatus,
  type PaymentTerminal,
  type TerminalProvider,
} from "@/lib/pos-terminals";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Intento de cobro guardado (auditoría y conciliación de la caja). */
export interface PaymentIntent {
  id: string;
  terminalId: string | null;
  terminalName: string | null;
  provider: TerminalProvider;
  clientKey: string | null;
  tableCode: string | null;
  amount: number;
  tip: number;
  status: IntentStatus;
  externalId: string | null;
  authCode: string | null;
  cardLast4: string | null;
  cardBrand: string | null;
  errorDetail: string | null;
  createdAt: string;
}

function mapTerminal(r: any): PaymentTerminal {
  return {
    id: r.id,
    name: r.name,
    provider: (r.provider ?? "manual") as TerminalProvider,
    mode: r.mode === "live" ? "live" : "test",
    method: (r.method ?? "tarjeta") as PaymentTerminal["method"],
    config: (r.config && typeof r.config === "object" ? r.config : {}) as Record<string, string>,
    bridgeUrl: r.bridge_url ?? null,
    supportsTip: Boolean(r.supports_tip ?? true),
    supportsVoid: Boolean(r.supports_void ?? false),
    active: Boolean(r.active ?? true),
    sort: Number(r.sort ?? 0),
  };
}

function mapIntent(r: any): PaymentIntent {
  return {
    id: r.id,
    terminalId: r.terminal_id ?? null,
    terminalName: r.terminal_name ?? null,
    provider: (r.provider ?? "manual") as TerminalProvider,
    clientKey: r.client_key ?? null,
    tableCode: r.table_code ?? null,
    amount: Number(r.amount ?? 0),
    tip: Number(r.tip ?? 0),
    status: (r.status ?? "pendiente") as IntentStatus,
    externalId: r.external_id ?? null,
    authCode: r.auth_code ?? null,
    cardLast4: r.card_last4 ?? null,
    cardBrand: r.card_brand ?? null,
    errorDetail: r.error_detail ?? null,
    createdAt: r.created_at ?? new Date().toISOString(),
  };
}

function toRow(t: Partial<PaymentTerminal>) {
  return {
    name: t.name ?? "Terminal",
    provider: t.provider ?? "manual",
    mode: t.mode ?? "test",
    method: t.method ?? "tarjeta",
    config: t.config ?? {},
    bridge_url: t.bridgeUrl?.trim() ? t.bridgeUrl.trim() : null,
    supports_tip: t.supportsTip ?? true,
    supports_void: t.supportsVoid ?? false,
    active: t.active ?? true,
    sort: t.sort ?? 0,
    updated_at: new Date().toISOString(),
  };
}

interface TerminalsState {
  terminals: PaymentTerminal[];
  intents: PaymentIntent[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
  load: () => Promise<void>;
  save: (t: Partial<PaymentTerminal>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Inicia un cobro en la máquina y lo deja registrado. */
  charge: (
    terminal: PaymentTerminal,
    req: Omit<ChargeRequest, "clientKey"> & { clientKey?: string; actorName?: string },
  ) => Promise<{ intentId: string | null; result: ChargeResult }>;
  /** Confirma a mano el resultado (BancoEstado y máquinas sin API). */
  confirm: (
    intentId: string,
    patch: { status: IntentStatus; authCode?: string; cardLast4?: string; detail?: string },
  ) => Promise<void>;
}

export const useTerminals = create<TerminalsState>((set, get) => ({
  terminals: [],
  intents: [],
  loading: false,
  loaded: false,
  error: null,

  load: async () => {
    set({ loading: true, error: null });
    const [t, i] = await Promise.all([
      supabase.from("payment_terminals").select("*").order("sort").order("created_at"),
      supabase
        .from("payment_intents")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(60),
    ]);
    const err = t.error ?? i.error;
    if (err) {
      set({ loading: false, loaded: true, error: dbErrorMessage(err) });
      return;
    }
    set({
      terminals: (t.data ?? []).map(mapTerminal),
      intents: (i.data ?? []).map(mapIntent),
      loading: false,
      loaded: true,
    });
  },

  save: async (t) => {
    const row = toRow({ ...DEFAULT_TERMINAL, ...t });
    const res = t.id
      ? await supabase.from("payment_terminals").update(row).eq("id", t.id)
      : await supabase.from("payment_terminals").insert(row);
    if (res.error) throw new Error(dbErrorMessage(res.error));
    await get().load();
  },

  remove: async (id) => {
    const { error } = await supabase.from("payment_terminals").delete().eq("id", id);
    if (error) throw new Error(dbErrorMessage(error));
    await get().load();
  },

  charge: async (terminal, req) => {
    const driver = driverFor(terminal.provider);
    const invalid = driver.validate(terminal);
    if (invalid) throw new Error(invalid);

    const clientKey = req.clientKey ?? terminalClientKey(req.reference, req.amount);

    // 1) Se registra el intento ANTES de tocar la máquina: si la tablet se
    //    apaga en medio del cobro, queda el rastro para conciliar.
    // La tabla de intentos ya no acepta escritura directa: todo pasa por
    // funciones con permiso, así nadie puede inventar cobros desde fuera.
    const { data: created } = await supabase.rpc("pos_payment_intent_create", {
      p_token: getPosToken(),
      p_terminal_id: terminal.id || null,
      p_client_key: clientKey,
      p_table_code: req.reference,
      p_amount: Math.round(req.amount),
      p_tip: Math.round(req.tip ?? 0),
      p_provider: terminal.provider,
    });
    const intentId = (created as { id?: string } | null)?.id ?? null;

    // 2) El driver hace lo suyo (deep link, puente local, nube o manual).
    let result: ChargeResult;
    try {
      result = await driver.charge(terminal, { ...req, clientKey });
    } catch (e) {
      result = {
        status: "rechazado",
        message: e instanceof Error ? e.message : "Error del terminal",
      };
    }

    // 3) Se guarda la respuesta normalizada.
    if (intentId) {
      await supabase.rpc("pos_payment_intent_update", {
        p_token: getPosToken(),
        p_intent_id: intentId,
        p_status: result.status,
        p_external_id: result.externalId ?? null,
        p_auth_code: result.authCode ?? null,
        p_card_last4: result.cardLast4 ?? null,
        p_card_brand: result.cardBrand ?? null,
        p_error_detail: result.status === "rechazado" ? (result.message ?? null) : null,
        p_raw: (result.raw ?? {}) as never,
      });
    }
    await get().load();
    return { intentId, result };
  },

  confirm: async (intentId, patch) => {
    const { error } = await supabase.rpc("pos_payment_intent_update", {
      p_token: getPosToken(),
      p_intent_id: intentId,
      p_status: patch.status,
      p_auth_code: patch.authCode ?? null,
      p_card_last4: patch.cardLast4 ?? null,
      p_error_detail: patch.detail ?? null,
    });
    if (error) throw new Error(dbErrorMessage(error));
    await get().load();
  },
}));
