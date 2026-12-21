import { supabase } from "@/integrations/supabase/client";
import { dbErrorMessage } from "@/lib/db-errors";
import { getPosToken } from "@/lib/pos-session";
import type { StaffMember } from "@/lib/pos-data";
import { resolvePosScope, type PosScope } from "@/lib/tenant/pos-scope";

import { mapStaff, type DbRow } from "./mappers";

/** Lanza el error de base con un mensaje entendible para el local. */
export function fail(error: { message: string } | null): void {
  if (error) throw new Error(dbErrorMessage(error));
}

/**
 * Update tolerante: si la columna todavía no existe en la base (migración
 * pos-fixes.sql pendiente) reintenta sin esos campos en lugar de romper.
 */
export async function softUpdate(
  table: string,
  row: Record<string, unknown>,
  optional: string[],
  match: { column: string; value: string },
  scope?: PosScope,
): Promise<void> {
  const activeScope = scope ?? (await resolvePosScope());
  const first = await supabase
    .from(table)
    .update(row)
    .eq(match.column, match.value)
    .eq("tenant_id", activeScope.tenantId)
    .eq("sucursal_id", activeScope.sucursalId);
  if (!first.error) return;
  const fallback: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) if (!optional.includes(k)) fallback[k] = v;
  if (Object.keys(fallback).length === 0) return;
  fail(
    (
      await supabase
        .from(table)
        .update(fallback)
        .eq(match.column, match.value)
        .eq("tenant_id", activeScope.tenantId)
        .eq("sucursal_id", activeScope.sucursalId)
    ).error,
  );
}

/** Dueño de la foto local: el turno o la sesión de administrador. */
export function cacheOwner(): string {
  const token = getPosToken();
  return token ? `t:${token.slice(0, 10)}` : "admin";
}

/**
 * Personal del turno, a prueba de versiones de la base.
 * 1) `staff_roster(p_token)` (resuelto y acotado en servidor).
 * 2) lectura de respaldo en `staff_safe`, siempre limitada a la sucursal activa.
 * Así el listado de garzones nunca queda vacío por una función desactualizada.
 */
export async function fetchStaffRoster(scope: PosScope): Promise<StaffMember[]> {
  const map = (rows: unknown): StaffMember[] =>
    (Array.isArray(rows) ? (rows as DbRow[]) : []).map(mapStaff);

  const withToken = await supabase.rpc("staff_roster", { p_token: getPosToken() });
  if (!withToken.error && map(withToken.data).length > 0) return map(withToken.data);

  const direct = await supabase
    .from("staff_safe")
    .select("id,name,role,active")
    .eq("active", true)
    .eq("sucursal_id", scope.sucursalId)
    .order("name");
  if (!direct.error && map(direct.data).length > 0) return map(direct.data);

  return [];
}
