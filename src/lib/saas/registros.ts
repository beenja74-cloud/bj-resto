import { supabase } from "@/integrations/supabase/client";

/**
 * Administración SaaS · Bitácora por sucursal consultada desde el panel general.
 *
 * Parte de la separación de `src/lib/saas.ts` por dominio (Fase 6). La
 * autorización real vive en las RPC/RLS de Supabase; este archivo sólo
 * traduce llamadas. Importa desde `@/lib/saas` (barrel) o desde aquí.
 */

/* ── Registros (bitácora) por sucursal, desde el panel general ───────────── */

export interface SaasLogRow {
  id: number;
  created_at: string;
  sucursal_id: string | null;
  sucursal: string | null;
  restaurante: string | null;
  client_id: string | null;
  session_id: string | null;
  staff_name: string | null;
  staff_role: string | null;
  kind: string;
  action: string;
  level: string;
  path: string | null;
  message: string | null;
  duration_ms: number | null;
  ip: string | null;
  meta: Record<string, unknown>;
}

export interface SaasLogSesion {
  id: string;
  client_id: string;
  sucursal_id: string | null;
  sucursal: string | null;
  staff_name: string | null;
  staff_role: string | null;
  ip: string | null;
  started_at: string;
  last_seen_at: string;
  active_ms: number;
  events_count: number;
  last_path: string | null;
  device_kind: string | null;
  platform: string | null;
  screen: string | null;
}

export interface SaasLogDispositivo {
  client_id: string;
  sucursal_id: string | null;
  sucursal: string | null;
  device_kind: string | null;
  platform: string | null;
  screen: string | null;
  timezone: string | null;
  last_ip: string | null;
  last_staff_name: string | null;
  first_seen_at: string;
  last_seen_at: string;
  total_active_ms: number;
  sessions_count: number;
}

export interface SaasLogResumen {
  eventos: number;
  errores: number;
  dinero: number;
  personas: number;
  dispositivos: number;
  minutos_uso: number;
  ultimo_evento: string | null;
}

function desde(horas: number): string {
  return new Date(Date.now() - horas * 3_600_000).toISOString();
}

export async function fetchSaasLogs(opts: {
  sucursalId?: string | null;
  horas?: number;
  kind?: string | null;
  level?: string | null;
  buscar?: string | null;
  limite?: number;
}): Promise<SaasLogRow[]> {
  const { data, error } = await supabase.rpc("saas_logs", {
    p_sucursal: opts.sucursalId ?? null,
    p_from: desde(opts.horas ?? 24),
    p_to: new Date().toISOString(),
    p_kind: opts.kind ?? null,
    p_level: opts.level ?? null,
    p_search: opts.buscar ?? null,
    p_limit: opts.limite ?? 300,
  });
  if (error) throw new Error(error.message);
  return (data as SaasLogRow[] | null) ?? [];
}

export async function fetchSaasLogSesiones(opts: {
  sucursalId?: string | null;
  horas?: number;
  limite?: number;
}): Promise<SaasLogSesion[]> {
  const { data, error } = await supabase.rpc("saas_log_sesiones", {
    p_sucursal: opts.sucursalId ?? null,
    p_from: desde(opts.horas ?? 24 * 7),
    p_to: new Date().toISOString(),
    p_limit: opts.limite ?? 200,
  });
  if (error) throw new Error(error.message);
  return (data as SaasLogSesion[] | null) ?? [];
}

export async function fetchSaasLogDispositivos(
  sucursalId?: string | null,
): Promise<SaasLogDispositivo[]> {
  const { data, error } = await supabase.rpc("saas_log_dispositivos", {
    p_sucursal: sucursalId ?? null,
    p_limit: 200,
  });
  if (error) throw new Error(error.message);
  return (data as SaasLogDispositivo[] | null) ?? [];
}

export async function fetchSaasLogResumen(opts: {
  sucursalId?: string | null;
  horas?: number;
}): Promise<SaasLogResumen | null> {
  const { data, error } = await supabase.rpc("saas_log_resumen", {
    p_sucursal: opts.sucursalId ?? null,
    p_from: desde(opts.horas ?? 24),
    p_to: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
  return (data as SaasLogResumen[] | null)?.[0] ?? null;
}
