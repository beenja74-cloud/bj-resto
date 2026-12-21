import { supabase } from "@/integrations/supabase/client";

export interface PosScope {
  tenantId: string;
  sucursalId: string;
  sucursalSlug: string;
}

export class PosScopeUnavailableError extends Error {
  constructor() {
    super("No se pudo validar una sucursal activa. La operación POS queda bloqueada.");
    this.name = "PosScopeUnavailableError";
  }
}

/**
 * Resuelve la frontera operativa en Postgres. No acepta IDs desde el navegador,
 * y falla cerrado si la sucursal está inactiva, archivada o no autorizada.
 */
export async function resolvePosScope(): Promise<PosScope> {
  const { data, error } = await supabase.rpc("pos_scope_operativo");
  if (error) throw new PosScopeUnavailableError();

  const row = (Array.isArray(data) ? data[0] : data) as {
    tenant_id?: unknown;
    sucursal_id?: unknown;
    sucursal_slug?: unknown;
  } | null;
  if (
    !row ||
    typeof row.tenant_id !== "string" ||
    typeof row.sucursal_id !== "string" ||
    typeof row.sucursal_slug !== "string" ||
    !row.tenant_id ||
    !row.sucursal_id ||
    !row.sucursal_slug
  ) {
    throw new PosScopeUnavailableError();
  }

  return {
    tenantId: row.tenant_id,
    sucursalId: row.sucursal_id,
    sucursalSlug: row.sucursal_slug,
  };
}
