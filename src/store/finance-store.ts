import { create } from "zustand";

import { DEFAULT_FINANCE_SETTINGS, costKey, type FinanceSettings } from "@/lib/finance";
import { DEFAULT_PROFILE, type PrinterProfile, type Transport } from "@/lib/printers";
import { supabase } from "@/integrations/supabase/client";
import { cachePrinters, cachedPrinters } from "@/lib/printer-cache";
import { resolvePosScope, type PosScope } from "@/lib/tenant/pos-scope";
import { wrapStoreActions } from "@/lib/error-engine";

export interface MenuCost {
  id: string;
  name: string;
  price: number;
  cost: number;
}

export interface PrintJob {
  id: string;
  profileName: string | null;
  doc: string;
  transport: string | null;
  status: "ok" | "error";
  detail: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface PrintJobInput {
  profile: PrinterProfile | null;
  doc: string;
  status: "ok" | "error";
  detail?: string | null;
  actorName?: string | null;
}

export interface FinanceState {
  loaded: boolean;
  loading: boolean;
  error: string | null;
  needsMigration: boolean;
  settings: FinanceSettings;
  costs: Record<string, number>;
  menuCosts: MenuCost[];
  printers: PrinterProfile[];
  jobs: PrintJob[];
  load: () => Promise<void>;
  saveSettings: (settings: FinanceSettings) => Promise<void>;
  saveCost: (menuItemId: string, cost: number) => Promise<void>;
  savePrinter: (profile: Partial<PrinterProfile> & { id?: string }) => Promise<void>;
  removePrinter: (id: string) => Promise<void>;
  logJob: (input: PrintJobInput) => Promise<void>;
}

const text = (value: unknown, fallback = ""): string => (value == null ? fallback : String(value));
const nullableText = (value: unknown): string | null => (value == null ? null : String(value));
const numberValue = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

function mapSettings(row: Record<string, unknown> | null | undefined): FinanceSettings {
  return {
    businessName: text(row?.["business_name"], DEFAULT_FINANCE_SETTINGS.businessName),
    taxId: nullableText(row?.["tax_id"]),
    address: nullableText(row?.["address"]),
    vatRate: numberValue(row?.["vat_rate"], DEFAULT_FINANCE_SETTINGS.vatRate),
    cardFee: numberValue(row?.["card_fee"], DEFAULT_FINANCE_SETTINGS.cardFee),
    transferFee: numberValue(row?.["transfer_fee"], DEFAULT_FINANCE_SETTINGS.transferFee),
    tipShare: numberValue(row?.["tip_share"], DEFAULT_FINANCE_SETTINGS.tipShare),
    dailyGoal: numberValue(row?.["daily_goal"]),
    monthlyGoal: numberValue(row?.["monthly_goal"]),
    fixedMonthlyCost: numberValue(row?.["fixed_monthly_cost"]),
    defaultFloat: numberValue(row?.["default_float"]),
    receiptFooter: text(row?.["receipt_footer"], DEFAULT_FINANCE_SETTINGS.receiptFooter),
  };
}

function mapPrinter(row: Record<string, unknown>): PrinterProfile {
  const paperWidth = numberValue(row["paper_width"], DEFAULT_PROFILE.paperWidth) === 58 ? 58 : 80;
  return {
    id: text(row["id"]),
    name: text(row["name"], DEFAULT_PROFILE.name),
    transport: text(row["transport"], DEFAULT_PROFILE.transport) as Transport,
    roles: Array.isArray(row["roles"]) ? (row["roles"] as PrinterProfile["roles"]) : [],
    host: nullableText(row["host"]),
    port: numberValue(row["port"], DEFAULT_PROFILE.port),
    bridgeUrl: nullableText(row["bridge_url"]),
    deviceName: nullableText(row["device_name"]),
    serviceUuid: nullableText(row["service_uuid"]),
    charUuid: nullableText(row["char_uuid"]),
    paperWidth,
    charsLine: numberValue(row["chars_line"], paperWidth === 58 ? 32 : 48),
    codepage: text(row["codepage"], DEFAULT_PROFILE.codepage),
    copies: numberValue(row["copies"], 1),
    cut: Boolean(row["cut"]),
    openDrawer: Boolean(row["open_drawer"]),
    beep: Boolean(row["beep"]),
    autoPrint: Boolean(row["auto_print"]),
    header: nullableText(row["header"]),
    footer: nullableText(row["footer"]),
    logoUrl: nullableText(row["logo_url"]),
    active: row["active"] == null ? true : Boolean(row["active"]),
    sort: numberValue(row["sort"]),
  };
}

function mapJob(row: Record<string, unknown>): PrintJob {
  return {
    id: text(row["id"]),
    profileName: nullableText(row["profile_name"]),
    doc: text(row["doc"]),
    transport: nullableText(row["transport"]),
    status: text(row["status"], "error") as PrintJob["status"],
    detail: nullableText(row["detail"]),
    actorName: nullableText(row["actor_name"]),
    createdAt: text(row["created_at"]),
  };
}

function failure(error: { message?: string } | null): Error {
  return new Error(error?.message || "No se pudo guardar la configuración financiera.");
}

function settingsRow(settings: FinanceSettings, scope: PosScope) {
  return {
    id: true,
    tenant_id: scope.tenantId,
    sucursal_id: scope.sucursalId,
    business_name: settings.businessName.trim(),
    tax_id: settings.taxId?.trim() || null,
    address: settings.address?.trim() || null,
    vat_rate: Math.max(0, Number(settings.vatRate) || 0),
    card_fee: Math.max(0, Number(settings.cardFee) || 0),
    transfer_fee: Math.max(0, Number(settings.transferFee) || 0),
    tip_share: Math.max(0, Number(settings.tipShare) || 0),
    daily_goal: Math.max(0, Math.round(Number(settings.dailyGoal) || 0)),
    monthly_goal: Math.max(0, Math.round(Number(settings.monthlyGoal) || 0)),
    fixed_monthly_cost: Math.max(0, Math.round(Number(settings.fixedMonthlyCost) || 0)),
    default_float: Math.max(0, Math.round(Number(settings.defaultFloat) || 0)),
    receipt_footer: settings.receiptFooter?.trim() || "",
  };
}

export const useFinance = create<FinanceState>((set, get) =>
  wrapStoreActions("finanzas", {
    loaded: false,
    loading: false,
    error: null,
    needsMigration: false,
    settings: DEFAULT_FINANCE_SETTINGS,
    costs: {},
    menuCosts: [],
    printers: [],
    jobs: [],

    async load() {
      if (get().loading) return;
      set({ loading: true, error: null, printers: [] });
      let scope: PosScope;
      try {
        scope = await resolvePosScope();
      } catch (error) {
        set({
          loading: false,
          loaded: true,
          error:
            error instanceof Error ? error.message : "No se pudo validar la sucursal operativa.",
          settings: DEFAULT_FINANCE_SETTINGS,
          costs: {},
          menuCosts: [],
          printers: [],
          jobs: [],
        });
        return;
      }
      const settingsQuery = supabase
        .from("finance_settings")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .limit(1)
        .maybeSingle();
      const printerQuery = supabase
        .from("printer_profiles")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .order("sort")
        .order("created_at");
      const [settings, menu, printers, jobs] = await Promise.all([
        settingsQuery,
        supabase
          .from("menu_items")
          .select("id,name,price,cost")
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
          .order("name"),
        printerQuery,
        supabase
          .from("print_jobs")
          .select("*")
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
          .order("created_at", { ascending: false })
          .limit(100),
      ]);
      const firstError = settings.error ?? menu.error ?? printers.error ?? jobs.error;
      const profiles = printers.error
        ? cachedPrinters(scope.sucursalSlug)
        : (printers.data ?? []).map((row) => mapPrinter(row as Record<string, unknown>));
      if (!printers.error) cachePrinters(profiles, scope.sucursalSlug);
      if (firstError) {
        set({
          loading: false,
          loaded: true,
          needsMigration: /relation|column|does not exist|schema cache/i.test(firstError.message),
          error: firstError.message,
          printers: profiles,
        });
        return;
      }
      const menuCosts = (menu.data ?? []).map((row) => ({
        id: text(row.id),
        name: text(row.name),
        price: numberValue(row.price),
        cost: numberValue(row.cost),
      }));
      const costs = Object.fromEntries(menuCosts.map((item) => [costKey(item.name), item.cost]));
      set({
        settings: mapSettings(settings.data as Record<string, unknown> | null),
        menuCosts,
        costs,
        printers: profiles,
        jobs: (jobs.data ?? []).map((row) => mapJob(row as Record<string, unknown>)),
        loading: false,
        loaded: true,
        needsMigration: false,
      });
    },

    async saveSettings(settings) {
      const scope = await resolvePosScope();
      const row = settingsRow(settings, scope);
      const result = await supabase
        .from("finance_settings")
        .update(row)
        .eq("id", true)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
      if (result.error) throw failure(result.error);
      set({ settings: mapSettings(row) });
    },

    async saveCost(menuItemId, cost) {
      const value = Math.max(0, Math.round(Number(cost) || 0));
      const scope = await resolvePosScope();
      const { error } = await supabase
        .from("menu_items")
        .update({ cost: value })
        .eq("id", menuItemId)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
      if (error) throw failure(error);
      set((state) => ({
        menuCosts: state.menuCosts.map((item) =>
          item.id === menuItemId ? { ...item, cost: value } : item,
        ),
        costs: Object.fromEntries(
          state.menuCosts.map((item) => [
            costKey(item.name),
            item.id === menuItemId ? value : item.cost,
          ]),
        ),
      }));
    },

    async savePrinter(profile) {
      const scope = await resolvePosScope();
      const row = {
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
        name: profile.name ?? DEFAULT_PROFILE.name,
        transport: profile.transport ?? DEFAULT_PROFILE.transport,
        roles: profile.roles ?? DEFAULT_PROFILE.roles,
        host: profile.host ?? null,
        port: profile.port ?? DEFAULT_PROFILE.port,
        bridge_url: profile.bridgeUrl ?? null,
        device_name: profile.deviceName ?? null,
        service_uuid: profile.serviceUuid ?? null,
        char_uuid: profile.charUuid ?? null,
        paper_width: profile.paperWidth ?? DEFAULT_PROFILE.paperWidth,
        chars_line: profile.charsLine ?? DEFAULT_PROFILE.charsLine,
        codepage: profile.codepage ?? DEFAULT_PROFILE.codepage,
        copies: profile.copies ?? DEFAULT_PROFILE.copies,
        cut: profile.cut ?? DEFAULT_PROFILE.cut,
        open_drawer: profile.openDrawer ?? DEFAULT_PROFILE.openDrawer,
        beep: profile.beep ?? DEFAULT_PROFILE.beep,
        auto_print: profile.autoPrint ?? DEFAULT_PROFILE.autoPrint,
        header: profile.header ?? null,
        footer: profile.footer ?? null,
        logo_url: profile.logoUrl ?? null,
        active: profile.active ?? DEFAULT_PROFILE.active,
        sort: profile.sort ?? 0,
      };
      const result = profile.id
        ? await supabase
            .from("printer_profiles")
            .update(row)
            .eq("id", profile.id)
            .eq("tenant_id", scope.tenantId)
            .eq("sucursal_id", scope.sucursalId)
        : await supabase.from("printer_profiles").insert(row);
      if (result.error) throw failure(result.error);
      await get().load();
    },

    async removePrinter(id) {
      const scope = await resolvePosScope();
      const { error } = await supabase
        .from("printer_profiles")
        .delete()
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
      if (error) throw failure(error);
      set((state) => ({ printers: state.printers.filter((printer) => printer.id !== id) }));
      cachePrinters(get().printers, scope.sucursalSlug);
    },

    async logJob(input) {
      const scope = await resolvePosScope();
      const { error } = await supabase.from("print_jobs").insert({
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
        profile_id: input.profile?.id ?? null,
        profile_name: input.profile?.name ?? null,
        doc: input.doc,
        transport: input.profile?.transport ?? "navegador",
        status: input.status,
        detail: input.detail ?? null,
        actor_name: input.actorName ?? null,
      });
      if (error) return;
      await get().load();
    },
  }),
);
