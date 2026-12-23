import { create } from "zustand";

import {
  movementsOfSession,
  paymentsOfSession,
  summarize,
  type CashMovement,
  type CashPayment,
  type CashSession,
  type ShiftHandover,
} from "@/lib/cash";
import { mapPayment, type DbRow } from "@/store/pos/mappers";
import { getPosToken } from "@/lib/pos-session";
import { sucursalSlug } from "@/lib/sucursal";
import { resolvePosScope } from "@/lib/tenant/pos-scope";
import type { PosActor } from "@/store/pos/types";
import { supabase } from "@/integrations/supabase/client";
import { wrapStoreActions } from "@/lib/error-engine";

export interface CashMovementInput {
  kind: CashMovement["kind"];
  amount: number;
  reason?: string | null;
  category?: string | null;
  supplier?: string | null;
  document?: string | null;
}

export interface HandoverInput {
  toStaffId: string | null;
  toStaffName: string;
  countedCash: number;
  notes?: string | null;
}

export interface CloseSessionInput {
  cash: number;
  card: number;
  transfer: number;
  notes?: string | null;
}

export interface CashState {
  tenantScope: string;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  syncedAt: number;
  sessions: CashSession[];
  movements: CashMovement[];
  handovers: ShiftHandover[];
  payments: CashPayment[];
  load: (days?: number) => Promise<void>;
  subscribe: () => () => void;
  openSession: (actor: PosActor | null, openingAmount: number) => Promise<void>;
  closeSession: (actor: PosActor | null, input: CloseSessionInput) => Promise<void>;
  addMovement: (actor: PosActor | null, input: CashMovementInput) => Promise<void>;
  handover: (actor: PosActor | null, input: HandoverInput) => Promise<void>;
}

const text = (value: unknown, fallback = ""): string => (value == null ? fallback : String(value));
const nullableText = (value: unknown): string | null => (value == null ? null : String(value));
const numberValue = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

function token(actor?: PosActor | null): string | null {
  const value = getPosToken();
  if (value) return value;
  // La sesión por correo de un administrador se valida por auth.uid() dentro
  // de pos_actor/pos_authorize; no necesita un PIN de turno adicional.
  if (actor?.kind === "admin") return null;
  throw new Error("No hay un turno de caja autenticado. Ingresa con tu PIN de turno.");
}

function mapSession(row: DbRow): CashSession {
  return {
    id: text(row["id"]),
    openedAt: text(row["opened_at"]),
    openedBy: nullableText(row["opened_by"]),
    openedByName: nullableText(row["opened_by_name"]),
    openingAmount: numberValue(row["opening_amount"]),
    closedAt: nullableText(row["closed_at"]),
    closedByName: nullableText(row["closed_by_name"]),
    countedCash: row["counted_cash"] == null ? null : numberValue(row["counted_cash"]),
    countedCard: row["counted_card"] == null ? null : numberValue(row["counted_card"]),
    countedTransfer: row["counted_transfer"] == null ? null : numberValue(row["counted_transfer"]),
    notes: nullableText(row["notes"]),
    status: text(row["status"], "cerrada") as CashSession["status"],
    clientKey: nullableText(row["client_key"]),
    pending: Boolean(row["pending"]),
  };
}

function mapMovement(row: DbRow): CashMovement {
  return {
    id: text(row["id"]),
    sessionId: nullableText(row["session_id"]),
    kind: text(row["kind"], "gasto") as CashMovement["kind"],
    amount: numberValue(row["amount"]),
    reason: nullableText(row["reason"]),
    staffName: nullableText(row["staff_name"]),
    category: nullableText(row["category"]),
    supplier: nullableText(row["supplier"]),
    document: nullableText(row["document"]),
    createdAt: text(row["created_at"]),
    clientKey: nullableText(row["client_key"]),
    pending: Boolean(row["pending"]),
  };
}

function mapHandover(row: DbRow): ShiftHandover {
  return {
    id: text(row["id"]),
    sessionId: nullableText(row["session_id"]),
    fromStaffName: nullableText(row["from_staff_name"]),
    toStaffName: nullableText(row["to_staff_name"]),
    countedCash: numberValue(row["counted_cash"]),
    expectedCash: numberValue(row["expected_cash"]),
    difference: numberValue(row["difference"]),
    notes: nullableText(row["notes"]),
    createdAt: text(row["created_at"]),
  };
}

function mapCashPayment(row: DbRow): CashPayment {
  const payment = mapPayment(row);
  const mapped: CashPayment = {
    id: payment.id,
    ticket: payment.ticket,
    tableCode: payment.tableCode,
    method: payment.method,
    amount: payment.amount,
    tip: payment.tip ?? 0,
    guests: payment.guests ?? 0,
    waiterName: payment.waiterName ?? null,
    cashierName: payment.cashierName,
    createdAt: payment.createdAt ?? text(row["created_at"]),
    sessionId: nullableText(row["cash_session_id"]),
  };
  if (payment.items !== undefined) mapped.items = payment.items;
  if (payment.discount !== undefined) mapped.discount = payment.discount;
  if (payment.note !== undefined) mapped.note = payment.note;
  if (payment.needsReview !== undefined) mapped.needsReview = payment.needsReview;
  if (payment.breakdown !== undefined) mapped.breakdown = payment.breakdown;
  if (payment.voidedAt !== undefined) mapped.voidedAt = payment.voidedAt;
  if (payment.voidReason !== undefined) mapped.voidReason = payment.voidReason;
  if (payment.voidedByName !== undefined) mapped.voidedByName = payment.voidedByName;
  return mapped;
}

function errorMessage(error: { message?: string } | null): string {
  return error?.message || "No se pudo sincronizar la caja.";
}

export function openSessionOf(sessions: CashSession[]): CashSession | null {
  return sessions.find((session) => session.status === "abierta") ?? null;
}

let cashLoadVersion = 0;
let cashLoadingScope = "";

export const useCash = create<CashState>((set, get) =>
  wrapStoreActions("caja", {
    tenantScope: sucursalSlug() ?? "",
    loaded: false,
    loading: false,
    error: null,
    syncedAt: 0,
    sessions: [],
    movements: [],
    handovers: [],
    payments: [],

    async load(days = 30) {
      const scope = sucursalSlug() ?? "";
      if (get().tenantScope !== scope) {
        cashLoadVersion += 1;
        cashLoadingScope = "";
        set({
          tenantScope: scope,
          loaded: false,
          loading: false,
          error: null,
          syncedAt: 0,
          sessions: [],
          movements: [],
          handovers: [],
          payments: [],
        });
      }
      if (get().loading && cashLoadingScope === scope) return;
      const requestVersion = ++cashLoadVersion;
      cashLoadingScope = scope;
      set({ loading: true, error: null });
      try {
        const posScope = await resolvePosScope();
        if (requestVersion !== cashLoadVersion || scope !== (sucursalSlug() ?? "")) return;
        const from = new Date(Date.now() - Math.max(1, days) * 86400000).toISOString();
        const [sessions, movements, handovers, payments] = await Promise.all([
          supabase
            .from("cash_sessions")
            .select("*")
            .eq("tenant_id", posScope.tenantId)
            .eq("sucursal_id", posScope.sucursalId)
            .order("opened_at", { ascending: false })
            .limit(200),
          supabase
            .from("cash_movements")
            .select("*")
            .eq("tenant_id", posScope.tenantId)
            .eq("sucursal_id", posScope.sucursalId)
            .gte("created_at", from)
            .order("created_at", { ascending: false })
            .limit(1000),
          supabase
            .from("shift_handovers")
            .select("*")
            .eq("tenant_id", posScope.tenantId)
            .eq("sucursal_id", posScope.sucursalId)
            .gte("created_at", from)
            .order("created_at", { ascending: false })
            .limit(500),
          supabase
            .from("payments")
            .select("*")
            .eq("tenant_id", posScope.tenantId)
            .eq("sucursal_id", posScope.sucursalId)
            .gte("created_at", from)
            .order("created_at", { ascending: false })
            .limit(2000),
        ]);
        if (requestVersion !== cashLoadVersion || scope !== (sucursalSlug() ?? "")) return;
        const firstError = sessions.error ?? movements.error ?? handovers.error ?? payments.error;
        if (firstError) {
          set({ loading: false, loaded: true, error: errorMessage(firstError) });
          return;
        }
        set({
          sessions: (sessions.data ?? []).map((row) => mapSession(row as DbRow)),
          movements: (movements.data ?? []).map((row) => mapMovement(row as DbRow)),
          handovers: (handovers.data ?? []).map((row) => mapHandover(row as DbRow)),
          payments: (payments.data ?? []).map((row) => mapCashPayment(row as DbRow)),
          loading: false,
          loaded: true,
          error: null,
          syncedAt: Date.now(),
        });
      } catch (e) {
        if (requestVersion !== cashLoadVersion || scope !== (sucursalSlug() ?? "")) return;
        set({ loading: false, loaded: true, error: errorMessage(e instanceof Error ? e : null) });
      } finally {
        if (requestVersion === cashLoadVersion) cashLoadingScope = "";
      }
    },

    subscribe() {
      const channel = supabase
        .channel(`cash-store-${Date.now()}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "cash_sessions" }, () => {
          void get().load();
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "cash_movements" }, () => {
          void get().load();
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "payments" }, () => {
          void get().load();
        })
        .subscribe();
      return () => {
        void supabase.removeChannel(channel);
      };
    },

    async openSession(actor, openingAmount) {
      await resolvePosScope();
      const { error } = await supabase.rpc("pos_open_cash_session", {
        p_token: token(actor),
        p_opening_amount: Math.max(0, Math.round(Number(openingAmount) || 0)),
      });
      if (error) throw new Error(errorMessage(error));
      await get().load();
    },

    async closeSession(actor, input) {
      await resolvePosScope();
      const scope = sucursalSlug() ?? "";
      if (get().tenantScope !== scope) await get().load();
      if (get().tenantScope !== scope)
        throw new Error("La sucursal de caja cambió. Actualiza la pantalla e intenta de nuevo.");
      const active = openSessionOf(get().sessions);
      if (!active) throw new Error("No hay caja abierta.");
      const expected = summarize(
        paymentsOfSession(get().payments, active),
        movementsOfSession(get().movements, active),
        active.openingAmount,
      ).efectivoEsperado;
      const { error } = await supabase.rpc("pos_close_cash_session", {
        p_token: token(actor),
        p_session_id: active.id,
        p_counted_cash: Math.round(Number(input.cash) || 0),
        p_counted_card: Math.round(Number(input.card) || 0),
        p_counted_transfer: Math.round(Number(input.transfer) || 0),
        p_notes: input.notes ?? null,
        p_expected_cash: Math.round(expected),
      });
      if (error) throw new Error(errorMessage(error));
      await get().load();
    },

    async addMovement(actor, input) {
      await resolvePosScope();
      const scope = sucursalSlug() ?? "";
      if (get().tenantScope !== scope) await get().load();
      if (get().tenantScope !== scope)
        throw new Error("La sucursal de caja cambió. Actualiza la pantalla e intenta de nuevo.");
      const active = openSessionOf(get().sessions);
      if (!active) throw new Error("Caja no abierta.");
      const { error } = await supabase.rpc("pos_cash_movement", {
        p_token: token(actor),
        p_session_id: active.id,
        p_kind: input.kind,
        p_amount: Math.max(0, Math.round(Number(input.amount) || 0)),
        p_reason: input.reason ?? null,
        p_category: input.category ?? null,
        p_supplier: input.supplier ?? null,
        p_document: input.document ?? null,
      });
      if (error) throw new Error(errorMessage(error));
      await get().load();
    },

    async handover(actor, input) {
      const posScope = await resolvePosScope();
      const scope = sucursalSlug() ?? "";
      if (get().tenantScope !== scope) await get().load();
      if (get().tenantScope !== scope)
        throw new Error("La sucursal de caja cambió. Actualiza la pantalla e intenta de nuevo.");
      const active = openSessionOf(get().sessions);
      if (!active) throw new Error("Caja no abierta.");
      const expected = summarize(
        paymentsOfSession(get().payments, active),
        movementsOfSession(get().movements, active),
        active.openingAmount,
      ).efectivoEsperado;
      const countedCash = Math.round(Number(input.countedCash) || 0);
      const { error } = await supabase.from("shift_handovers").insert({
        tenant_id: posScope.tenantId,
        sucursal_id: posScope.sucursalId,
        session_id: active.id,
        from_staff_id: actor?.id ?? null,
        from_staff_name: actor?.name ?? null,
        to_staff_id: input.toStaffId,
        to_staff_name: input.toStaffName,
        counted_cash: countedCash,
        expected_cash: Math.round(expected),
        difference: countedCash - Math.round(expected),
        notes: input.notes ?? null,
      });
      if (error) throw new Error(errorMessage(error));
      await get().load();
    },
  }),
);

if (typeof window !== "undefined") {
  window.addEventListener("bjresto:tenant-change", () => {
    cashLoadVersion += 1;
    cashLoadingScope = "";
    useCash.setState({
      tenantScope: sucursalSlug() ?? "",
      loaded: false,
      loading: false,
      error: null,
      syncedAt: 0,
      sessions: [],
      movements: [],
      handovers: [],
      payments: [],
    });
  });
}
