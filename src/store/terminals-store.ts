import { create } from "zustand";
import { supabase } from "@/integrations/supabase/client";
import { dbErrorMessage } from "@/lib/db-errors";
import { getPosToken } from "@/lib/pos-session";
import { resolvePosScope } from "@/lib/tenant/pos-scope";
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
import { wrapStoreActions } from "@/lib/error-engine";

let terminalsLoadGeneration = 0;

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

export const useTerminals = create<TerminalsState>((set, get) =>
  wrapStoreActions("terminales", {
    terminals: [],
    intents: [],
    loading: false,
    loaded: false,
    error: null,

    load: async () => {
      const generation = ++terminalsLoadGeneration;
      set({ loading: true, loaded: false, error: null, terminals: [], intents: [] });
      let scope;
      try {
        scope = await resolvePosScope();
      } catch (error) {
        if (generation !== terminalsLoadGeneration) return;
        set({
          loading: false,
          loaded: true,
          error: error instanceof Error ? error.message : "Sucursal operativa no disponible",
        });
        return;
      }
      if (generation !== terminalsLoadGeneration) return;

      const [t, i] = await Promise.all([
        supabase
          .from("payment_terminals")
          .select("*")
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
          .order("sort")
          .order("created_at"),
        supabase
          .from("payment_intents")
          .select("*")
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
          .order("created_at", { ascending: false })
          .limit(60),
      ]);
      if (generation !== terminalsLoadGeneration) return;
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
      const scope = await resolvePosScope();
      const row = toRow({ ...DEFAULT_TERMINAL, ...t });
      const res = t.id
        ? await supabase
            .from("payment_terminals")
            .update(row)
            .eq("id", t.id)
            .eq("tenant_id", scope.tenantId)
            .eq("sucursal_id", scope.sucursalId)
            .select("id")
        : await supabase
            .from("payment_terminals")
            .insert({ ...row, tenant_id: scope.tenantId, sucursal_id: scope.sucursalId })
            .select("id");
      if (res.error) throw new Error(dbErrorMessage(res.error));
      if (t.id && !res.data?.length)
        throw new Error("La terminal no pertenece a la sucursal operativa actual.");
      await get().load();
    },

    remove: async (id) => {
      const scope = await resolvePosScope();
      const { data, error } = await supabase
        .from("payment_terminals")
        .delete()
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .select("id");
      if (error) throw new Error(dbErrorMessage(error));
      if (!data?.length)
        throw new Error("La terminal no pertenece a la sucursal operativa actual.");
      await get().load();
    },

    charge: async (terminal, req) => {
      const scope = await resolvePosScope();
      const { data: savedTerminal, error: terminalError } = await supabase
        .from("payment_terminals")
        .select("*")
        .eq("id", terminal.id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .eq("active", true)
        .maybeSingle();
      if (terminalError) throw new Error(dbErrorMessage(terminalError));
      if (!savedTerminal)
        throw new Error("Terminal inexistente, inactiva o fuera de la sucursal operativa.");

      const currentTerminal = mapTerminal(savedTerminal);
      const driver = driverFor(currentTerminal.provider);
      const invalid = driver.validate(currentTerminal);
      if (invalid) throw new Error(invalid);

      const clientKey = req.clientKey ?? terminalClientKey(req.reference, req.amount);

      // 1) Se registra el intento ANTES de tocar la máquina: si la tablet se
      //    apaga en medio del cobro, queda el rastro para conciliar.
      // La tabla de intentos ya no acepta escritura directa: todo pasa por
      // funciones con permiso, así nadie puede inventar cobros desde fuera.
      const { data: created, error: createError } = await supabase.rpc("pos_payment_intent_begin", {
        p_token: getPosToken(),
        p_terminal_id: currentTerminal.id || null,
        p_client_key: clientKey,
        p_table_code: req.reference,
        p_amount: Math.round(req.amount),
        p_tip: Math.round(req.tip ?? 0),
        p_provider: currentTerminal.provider,
      });
      if (createError) throw new Error(dbErrorMessage(createError));
      const createdRow = (Array.isArray(created) ? created[0] : created) as {
        intent_id?: string;
        should_start?: boolean;
        current_status?: string;
      } | null;
      const intentId = createdRow?.intent_id ?? null;
      if (!intentId)
        throw new Error("El servidor no registró el intento de cobro; no se inició el terminal.");
      if (!createdRow?.should_start) {
        await get().load();
        throw new Error(
          `Ya existe un intento ${createdRow?.current_status ?? "pendiente"}; no se inició otro cobro.`,
        );
      }

      // 2) El driver hace lo suyo (deep link, puente local, nube o manual).
      let result: ChargeResult;
      try {
        result = await driver.charge(currentTerminal, { ...req, clientKey });
      } catch (e) {
        result = {
          status: "rechazado",
          message: e instanceof Error ? e.message : "Error del terminal",
        };
      }

      // 3) Se guarda la respuesta normalizada.
      if (intentId && result.status !== "pendiente") {
        const { error: updateError } = await supabase.rpc("pos_payment_intent_update", {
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
        if (updateError)
          throw new Error(
            "El cobro pudo iniciarse, pero no se guardó su respuesta. No repitas el cobro; revisa el intento en caja.",
          );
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
  }),
);
