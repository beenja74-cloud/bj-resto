import { supabase } from "@/integrations/supabase/client";

/**
 * Administración SaaS · Cuentas del panel general y locales visibles por cuenta.
 *
 * Parte de la separación de `src/lib/saas.ts` por dominio (Fase 6). La
 * autorización real vive en las RPC/RLS de Supabase; este archivo sólo
 * traduce llamadas. Importa desde `@/lib/saas` (barrel) o desde aquí.
 */

/* ── Cuentas del panel general (dueño / operador) ────────────────────────── */

/**
 * Cuentas del panel general, de mayor a menor mando:
 *  · superadmin → equipo de desarrollo; sólo ellos se administran entre sí
 *  · dueno      → administra el servicio y a los operadores
 *  · operador   → sólo mira
 */
export type RolPanel = "superadmin" | "dueno" | "operador";

/** Peso de cada rol, para comparar quién manda sobre quién. */
export function rangoRol(rol: RolPanel | null): number {
  if (rol === "superadmin") return 3;
  if (rol === "dueno") return 2;
  if (rol === "operador") return 1;
  return 0;
}

export interface CuentaPanel {
  correo: string;
  rol: RolPanel;
  activo: boolean;
  nota: string | null;
  creado: string;
  tiene_cuenta: boolean;
}

/** Rol de quien está mirando el panel; `null` = sin acceso. */
export async function miRolPanel(): Promise<RolPanel | null> {
  const { data, error } = await supabase.rpc("saas_mi_rol");
  if (error) return null;
  return (data as RolPanel | null) ?? null;
}

export async function fetchCuentasPanel(): Promise<CuentaPanel[]> {
  const { data, error } = await supabase.rpc("saas_equipo_listar");
  if (error) throw new Error(error.message);
  return (data as CuentaPanel[] | null) ?? [];
}

export async function guardarCuentaPanel(opts: {
  correo: string;
  rol: RolPanel;
  activo?: boolean;
  nota?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc("saas_equipo_guardar", {
    p_correo: opts.correo,
    p_rol: opts.rol,
    p_activo: opts.activo ?? true,
    p_nota: opts.nota ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function eliminarCuentaPanel(correo: string): Promise<void> {
  const { error } = await supabase.rpc("saas_equipo_eliminar", { p_correo: correo });
  if (error) throw new Error(error.message);
}

/* ── Locales que puede ver cada cuenta del panel (archivo 86) ─────────────── */

/** Sucursales asignadas a una cuenta. Vacío = no ve ninguna. */
export async function fetchSucursalesDeCuenta(correo: string): Promise<string[]> {
  const { data, error } = await supabase.rpc("saas_cuenta_sucursales", { p_correo: correo });
  if (error) throw new Error(error.message);
  return ((data as { sucursal_id: string }[] | null) ?? []).map((r) => String(r.sucursal_id));
}

/** Reemplaza la lista de locales permitidos de una cuenta. */
export async function guardarSucursalesDeCuenta(
  correo: string,
  sucursales: string[],
): Promise<void> {
  const { error } = await supabase.rpc("saas_cuenta_sucursales_guardar", {
    p_correo: correo,
    p_sucursales: sucursales,
  });
  if (error) throw new Error(error.message);
}
